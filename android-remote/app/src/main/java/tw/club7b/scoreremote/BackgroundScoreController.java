package tw.club7b.scoreremote;

import android.content.Context;
import android.os.SystemClock;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.firestore.DocumentReference;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FieldValue;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.ListenerRegistration;
import com.google.firebase.firestore.Source;
import com.google.firebase.firestore.SetOptions;
import java.util.ArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

final class BackgroundScoreController {
    private static final String FIREBASE_APP_NAME = "7b-recording-score";
    private static final String FIREBASE_PROJECT_ID = "badminton-7a1c3";
    private static final String FIREBASE_API_KEY = "AIzaSyBrakbTPK7UqEChPBI6pM8-i03IcLq0IvM";
    private static final String FIREBASE_APP_ID = "1:883534015507:web:a7f6fb318151b6d07563e6";

    interface Callback {
        void onComplete(boolean success, String message, VolumeKeyInterpreter.Action action);
    }

    interface WarmUpCallback {
        void onComplete(boolean success, String message);
    }

    interface FullscreenCallback {
        void onComplete(boolean success, String message);
    }

    void useOneShuttle(FullscreenCallback callback) {
        sendShuttleCommand(VolumeKeyInterpreter.Action.USE_SHUTTLE, "已使用 1 顆球", callback);
    }

    void returnOneShuttle(FullscreenCallback callback) {
        sendShuttleCommand(VolumeKeyInterpreter.Action.RETURN_SHUTTLE, "已加回 1 顆球", callback);
    }

    private long lastGenderToggleAt = Long.MIN_VALUE;

    void toggleGenderGrouping(FullscreenCallback callback) {
        long now = SystemClock.uptimeMillis();
        // Long.MIN_VALUE subtraction overflows, so an unset stamp must not count as a recent toggle.
        if (lastGenderToggleAt != Long.MIN_VALUE && now - lastGenderToggleAt < 800L) return;
        lastGenderToggleAt = now;
        if (callback != null) callback.onComplete(true, "切換性別");
        submitDirect(VolumeKeyInterpreter.Action.TOGGLE_GENDER, (success, message, ignored) -> {
            if (!success && callback != null) callback.onComplete(false, message);
        }, now);
    }

    private void sendShuttleCommand(VolumeKeyInterpreter.Action action, String successMessage, FullscreenCallback callback) {
        sendAction(new Request(action, (success, message, ignored) -> {
            if (callback != null) callback.onComplete(success, success ? successMessage : message);
        }, System.currentTimeMillis(), SystemClock.uptimeMillis()));
    }

    private final Context context;
    private final FirebaseFirestore firestore;
    private static final long START_ECHO_SUPPRESS_MS = 500L;
    private static final long LISTENER_RETRY_BASE_MS = 3_000L;
    private static final long LISTENER_RETRY_MAX_MS = 60_000L;
    private static final long WRITE_ACK_TIMEOUT_MS = 2_500L;
    private static final String SLOW_WRITE_MESSAGE = "網路較慢，指令排隊中，請勿重按";
    private final android.os.Handler retryHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final android.os.Handler feedbackHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private int listenerRetryAttempt;
    private final OfficialStartGate officialStartGate = new OfficialStartGate();
    private ListenerRegistration matchListener;
    private String listenedRoomId = "";
    private boolean matchKnown;
    private String matchId = "";
    private boolean matchActive;
    private boolean matchFinished;
    private boolean matchStarted;
    private String startedLatchMatchId = "";
    private String startRequestedMatchId = "";
    private long officialStartRetryAt = Long.MIN_VALUE;
    private long suppressScoreUntil = Long.MIN_VALUE;

    BackgroundScoreController(Context context) {
        this.context = context.getApplicationContext();
        firestore = firestore(this.context);
    }

    static FirebaseFirestore firestore(Context context) {
        FirebaseApp app;
        try {
            app = FirebaseApp.getInstance(FIREBASE_APP_NAME);
        } catch (IllegalStateException missing) {
            FirebaseOptions options = new FirebaseOptions.Builder()
                    .setApplicationId(FIREBASE_APP_ID)
                    .setApiKey(FIREBASE_API_KEY)
                    .setProjectId(FIREBASE_PROJECT_ID)
                    .build();
            app = FirebaseApp.initializeApp(context.getApplicationContext(), options, FIREBASE_APP_NAME);
            if (app == null) throw new IllegalStateException("無法啟動比分同步");
        }
        return FirebaseFirestore.getInstance(app);
    }

    synchronized void submitDirect(VolumeKeyInterpreter.Action action, Callback callback) {
        submitDirect(action, callback, SystemClock.uptimeMillis());
    }

    // inputAt is the key or touch event time on the uptime clock, so a busy main thread shows up as input lag.
    // P4 swipes use this path; it still goes through the official-start gate so a double swipe can start the match.
    synchronized void submitDirect(VolumeKeyInterpreter.Action action, Callback callback, long inputAt) {
        if (action != VolumeKeyInterpreter.Action.TEAM_A_PLUS
                && action != VolumeKeyInterpreter.Action.TEAM_B_PLUS
                && action != VolumeKeyInterpreter.Action.UNDO
                && action != VolumeKeyInterpreter.Action.TOGGLE_GENDER) return;
        ensureMatchListener(RemoteSessionStore.getSession(context));
        submitResolved(action, callback, inputAt);
    }

    synchronized void submit(VolumeKeyInterpreter.Action action, Callback callback) {
        submit(action, callback, SystemClock.uptimeMillis());
    }

    synchronized void submit(VolumeKeyInterpreter.Action action, Callback callback, long inputAt) {
        if (action == null || action == VolumeKeyInterpreter.Action.NONE) return;
        boolean scoreAction = action == VolumeKeyInterpreter.Action.TEAM_A_PLUS
                || action == VolumeKeyInterpreter.Action.TEAM_B_PLUS;
        RemoteSessionStore.Session session = RemoteSessionStore.getSession(context);
        ensureMatchListener(session);
        if (scoreAction && session.isAuthorized() && !matchKnown) {
            liveScoreReference(session).get().addOnCompleteListener(task -> {
                if (task.isSuccessful() && task.getResult() != null) updateMatch(task.getResult());
                submitResolved(action, callback, inputAt);
            });
            return;
        }
        submitResolved(action, callback, inputAt);
    }

    private synchronized void submitResolved(VolumeKeyInterpreter.Action action, Callback callback, long inputAt) {
        sendAction(new Request(action, callback, System.currentTimeMillis(), inputAt));
    }

    private synchronized boolean awaitingOfficialStart() {
        if (!(matchKnown && matchActive && !matchFinished && !matchStarted && !matchId.isEmpty())) return false;
        // A start the scorer never applied must not stick. After a short gap the camera key sends it again.
        return !matchId.equals(startRequestedMatchId) || SystemClock.uptimeMillis() >= officialStartRetryAt;
    }

    // The camera key only sends the official start. It never scores, undoes, or changes the shuttle count.
    synchronized boolean consumeCameraAsOfficialStart(FullscreenCallback callback) {
        RemoteSessionStore.Session session = RemoteSessionStore.getSession(context);
        if (!session.isAuthorized()) {
            if (callback != null) callback.onComplete(false, "請先連接球局並登入管理員");
            return true;
        }
        ensureMatchListener(session);
        // Every press sends a command. A phone that still shows the previous match must not swallow the key.
        beginOfficialStart(callback);
        return true;
    }

    private void beginOfficialStart(FullscreenCallback callback) {
        String requestedMatchId = matchId;
        startRequestedMatchId = requestedMatchId;
        officialStartRetryAt = SystemClock.uptimeMillis() + 1500L;
        suppressScoreUntil = SystemClock.uptimeMillis() + START_ECHO_SUPPRESS_MS;
        startOfficialMatch((success, message) -> {
            if (!success) clearStartRequest(requestedMatchId);
            if (callback != null) callback.onComplete(success, success ? "比賽正式開始" : message);
        });
    }

private synchronized void clearStartRequest(String requestedMatchId) {
        if (!requestedMatchId.equals(startRequestedMatchId)) return;
        startRequestedMatchId = "";
        officialStartRetryAt = Long.MIN_VALUE;
    }

    private synchronized void ensureMatchListener(RemoteSessionStore.Session session) {
        if (!session.isAuthorized()) return;
        LocalLinkClient.shared(context).ensureStarted(session);
        if (matchListener != null && session.roomId.equals(listenedRoomId)) return;
        if (matchListener != null) matchListener.remove();
        matchListener = null;
        retryHandler.removeCallbacksAndMessages(null);
        listenerRetryAttempt = 0;
        listenedRoomId = session.roomId;
        matchKnown = false;
        matchStarted = false;
        startedLatchMatchId = "";
        startRequestedMatchId = "";
        officialStartRetryAt = Long.MIN_VALUE;
        suppressScoreUntil = Long.MIN_VALUE;
        officialStartGate.reset();
        attachMatchListener(session);
    }

    // Firestore stops a listener for good after an error (for example an exhausted quota). Keeping the
    // old matchId would stamp every later press with a finished match, so forget it and re-attach.
    private synchronized void attachMatchListener(RemoteSessionStore.Session session) {
        String roomId = session.roomId;
        matchListener = liveScoreReference(session).addSnapshotListener((snapshot, error) -> {
            if (error == null && snapshot != null) {
                listenerRetryAttempt = 0;
                updateMatch(snapshot);
                return;
            }
            if (error != null) onMatchListenerFailed(roomId, error);
        });
    }

    private synchronized void onMatchListenerFailed(String roomId, Exception error) {
        ErrorLog.record(context, "score", "比分監聽中斷", error);
        if (!roomId.equals(listenedRoomId)) return;
        if (matchListener != null) matchListener.remove();
        matchListener = null;
        matchKnown = false;
        long delay = Math.min(LISTENER_RETRY_MAX_MS, LISTENER_RETRY_BASE_MS << Math.min(listenerRetryAttempt, 4));
        listenerRetryAttempt++;
        retryHandler.postDelayed(() -> {
            synchronized (BackgroundScoreController.this) {
                if (matchListener != null || !roomId.equals(listenedRoomId)) return;
                RemoteSessionStore.Session session = RemoteSessionStore.getSession(context);
                if (session.isAuthorized() && roomId.equals(session.roomId)) attachMatchListener(session);
            }
        }, delay);
    }

    private synchronized void updateMatch(DocumentSnapshot snapshot) {
        long now = SystemClock.uptimeMillis();
        Map<String, Object> match = snapshot.exists() ? mapValue(snapshot.get("match")) : new HashMap<>();
        Object id = match.get("matchId");
        Object startedAt = match.get("startedAt");
        String nextMatchId = id == null ? "" : String.valueOf(id);
        boolean nextActive = Boolean.TRUE.equals(match.get("active"));
        boolean nextFinished = match.get("winner") != null;
        boolean startedNow = startedAt != null && !String.valueOf(startedAt).isEmpty();
        if (!nextMatchId.equals(startedLatchMatchId)) {
            startedLatchMatchId = nextMatchId;
            suppressScoreUntil = startedNow ? now + START_ECHO_SUPPRESS_MS : Long.MIN_VALUE;
            matchStarted = startedNow;
            if (!nextMatchId.equals(startRequestedMatchId)) {
                startRequestedMatchId = "";
                officialStartRetryAt = Long.MIN_VALUE;
            }
        } else if (!nextActive || nextFinished || !startedNow) {
            matchStarted = false;
        } else {
            if (!matchStarted) suppressScoreUntil = Math.max(suppressScoreUntil, now + START_ECHO_SUPPRESS_MS);
            matchStarted = true;
        }
        matchId = nextMatchId;
        matchActive = nextActive;
        matchFinished = nextFinished;
        matchKnown = true;
        DocumentReference room = snapshot.getReference().getParent().getParent();
        if (room != null) LocalLinkClient.shared(context).setMatchActive(room.getId(), nextActive);
        ErrorLog.setMatchInProgress(nextActive && !nextFinished);
    }

    synchronized void release() {
        retryHandler.removeCallbacksAndMessages(null);
        if (matchListener != null) matchListener.remove();
        matchListener = null;
        listenedRoomId = "";
        matchKnown = false;
    }

    void warmUp(WarmUpCallback callback) {
        RemoteSessionStore.Session session = RemoteSessionStore.getSession(context);
        if (!session.isAuthorized()) {
            callback.onComplete(false, "請先連接球局並登入管理員");
            return;
        }
        ensureMatchListener(session);
        liveScoreReference(session).get(Source.SERVER)
                .addOnSuccessListener(snapshot -> callback.onComplete(
                        snapshot.exists(),
                        snapshot.exists() ? "即時比分已連線" : "找不到即時比分，請回 App 重新整理"
                ))
                .addOnFailureListener(error -> callback.onComplete(false, errorMessage(error)));
    }

    void startOfficialMatch(FullscreenCallback callback) {
        RemoteSessionStore.Session session = RemoteSessionStore.getSession(context);
        if (!session.isAuthorized()) {
            callback.onComplete(false, "請先連接球局並登入管理員");
            return;
        }
        ensureMatchListener(session);
        DocumentReference remoteControl = remoteControlReference(session);
        long clientCreatedAt = System.currentTimeMillis();
        // A finished match still cached on the phone is the previous one. Stamping that id makes the
        // scoreboard treat this press as too early and ignore it, so the key does nothing until a
        // score press takes the other start path. An unknown id means the match on screen.
        String matchId = cachedPreStartMatchId();
        if (matchId == null) matchId = "";
        Map<String, Object> updates = officialStartUpdates(matchId, clientCreatedAt);
        boolean direct = sendDirect("officialStart", updates.get("officialStartCommand"));
        Feedback feedback = new Feedback((success, message) -> callback.onComplete(success, message));
        remoteControl.set(updates, SetOptions.merge())
                .addOnSuccessListener(ignored -> feedback.report(true, "已送出正式開始比賽"))
                .addOnFailureListener(error -> feedback.report(false, errorMessage(error)));
        feedback.awaitAck(direct, "已送出正式開始比賽");
    }

    private boolean sendDirect(String type, Object command) {
        if (!(command instanceof Map)) return false;
        Map<String, Object> message = new HashMap<>();
        for (Map.Entry<?, ?> entry : ((Map<?, ?>) command).entrySet()) {
            if (!"createdAt".equals(entry.getKey())) message.put(String.valueOf(entry.getKey()), entry.getValue());
        }
        message.put("type", type);
        return LocalLinkClient.shared(context).send(message);
    }

    private static Map<String, Object> officialStartUpdates(String matchId, long clientCreatedAt) {
        Map<String, Object> command = new HashMap<>();
        command.put("id", java.util.UUID.randomUUID().toString());
        command.put("matchId", matchId);
        command.put("clientCreatedAt", clientCreatedAt);
        command.put("createdAt", FieldValue.serverTimestamp());
        Map<String, Object> updates = new HashMap<>();
        updates.put("officialStartCommand", command);
        updates.put("updatedAt", FieldValue.serverTimestamp());
        return updates;
    }

    private synchronized String knownMatchId() {
        return matchKnown ? matchId : null;
    }

    private synchronized String cachedPreStartMatchId() {
        return matchKnown && matchActive && !matchFinished && !matchStarted && !matchId.isEmpty() ? matchId : null;
    }

    void markBroadcastRecordingStarted(long clientStartedAt, FullscreenCallback callback) {
        RemoteSessionStore.Session session = RemoteSessionStore.getSession(context);
        if (!session.isAuthorized()) {
            callback.onComplete(false, "請先連接球局並登入管理員");
            return;
        }
        Map<String, Object> command = new HashMap<>();
        command.put("id", java.util.UUID.randomUUID().toString());
        command.put("clientCreatedAt", clientStartedAt);
        command.put("createdAt", FieldValue.serverTimestamp());
        Map<String, Object> updates = new HashMap<>();
        updates.put("recordingStartCommand", command);
        updates.put("updatedAt", FieldValue.serverTimestamp());
        remoteControlReference(session).set(updates, SetOptions.merge())
                .addOnSuccessListener(ignored -> callback.onComplete(true, "已記錄錄影開始時間"))
                .addOnFailureListener(error -> callback.onComplete(false, errorMessage(error)));
    }

    void publishRememberedRecordingStart() {
        publishRememberedRecordingStart(0);
    }

    private void publishRememberedRecordingStart(int attempt) {
        long startedAt = RecordingUploadStore.pendingRecordingStart(context, System.currentTimeMillis());
        if (startedAt <= 0L) return;
        markBroadcastRecordingStarted(startedAt, (success, message) -> {
            if (success) {
                RecordingUploadStore.markRecordingStartPublished(context, startedAt);
                return;
            }
            if (attempt >= 4) return;
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(
                    () -> publishRememberedRecordingStart(attempt + 1), 15_000L);
        });
    }

    private void sendAction(Request request) {
        RemoteSessionStore.Session session = RemoteSessionStore.getSession(context);
        if (!session.isAuthorized()) {
            if (request.callback != null) request.callback.onComplete(false, "請先連接球局並登入管理員", request.action);
            return;
        }
        DocumentReference liveScore = liveScoreReference(session);
        DocumentReference remoteControl = remoteControlReference(session);
        String cachedMatchId = knownMatchId();
        if (cachedMatchId != null) {
            deliverAction(remoteControl, request, cachedMatchId);
            return;
        }
        liveScore.get().addOnCompleteListener(task -> {
            String matchId = "";
            if (task.isSuccessful() && task.getResult() != null && task.getResult().exists()) {
                updateMatch(task.getResult());
                String known = knownMatchId();
                matchId = known == null ? "" : known;
            }
            deliverAction(remoteControl, request, matchId);
        });
    }

    private void deliverAction(DocumentReference remoteControl, Request request, String matchId) {
        String id = java.util.UUID.randomUUID().toString();
        Map<String, Object> command = actionCommand(request, matchId, id);
        if ("".equals(command.get("action"))) {
            if (request.callback != null) request.callback.onComplete(false, "無法辨識的計分鍵", request.action);
            return;
        }
        Feedback feedback = new Feedback((success, message) -> {
            if (request.callback != null) request.callback.onComplete(success, message, request.action);
        });
        long handoffAt = System.currentTimeMillis();
        boolean direct = sendDirect("action", command);
        // Only the Firestore copy can carry the link send time, which splits a late press into phone and network parts.
        command.put("handoffAt", handoffAt);
        if (direct) command.put("linkSentAt", System.currentTimeMillis());
        remoteControl.getParent().document("score-" + id).set(command)
                .addOnSuccessListener(ignored -> feedback.report(true, "已送出遙控器指令"))
                .addOnFailureListener(error -> feedback.report(false, errorMessage(error)));
        feedback.awaitAck(direct, "已送出遙控器指令");
    }

    // Reports once: right away when the direct link delivered, otherwise on the Firestore ack.
    // A queued offline write still lands later, so the slow notice warns against a second press.
    private final class Feedback {
        private final AtomicBoolean reported = new AtomicBoolean(false);
        private final FullscreenCallback callback;
        private final Runnable slow = () -> report(false, SLOW_WRITE_MESSAGE);

        Feedback(FullscreenCallback callback) {
            this.callback = callback;
        }

        void awaitAck(boolean deliveredDirectly, String successMessage) {
            if (deliveredDirectly) report(true, successMessage);
            else feedbackHandler.postDelayed(slow, WRITE_ACK_TIMEOUT_MS);
        }

        void report(boolean success, String message) {
            if (!reported.compareAndSet(false, true)) return;
            feedbackHandler.removeCallbacks(slow);
            if (!success) ErrorLog.record(context, "score", message, null);
            callback.onComplete(success, message);
        }
    }

    private static Map<String, Object> actionCommand(Request request, String matchId, String id) {
        Map<String, Object> command = new HashMap<>();
        command.put("id", id);
        command.put("action", actionName(request.action));
        command.put("matchId", matchId);
        command.put("clientCreatedAt", request.clientCreatedAt);
        command.put("inputLagMs", request.inputLagMs);
        return command;
    }

    private static String actionName(VolumeKeyInterpreter.Action action) {
        switch (action) {
            case UNDO:
                return "undo";
            case TEAM_A_PLUS:
                return "teamAPlus";
            case TEAM_B_PLUS:
                return "teamBPlus";
            case USE_SHUTTLE:
                return "useShuttle";
            case RETURN_SHUTTLE:
                return "returnShuttle";
            case TOGGLE_GENDER:
                return "toggleGender";
            default:
                return "";
        }
    }

    // The fullscreen score paints these live-score fields. Write the flipped value itself.
    private void publishGenderState(FullscreenCallback callback) {
        RemoteSessionStore.Session session = RemoteSessionStore.getSession(context);
        if (!session.isAuthorized()) {
            if (callback != null) callback.onComplete(false, "請先連接球局並登入管理員");
            return;
        }
        DocumentReference room = firestore.collection("badmintonRooms").document(session.roomId);
        DocumentReference liveScore = liveScoreReference(session);
        room.get(Source.SERVER).addOnCompleteListener(roomTask -> {
            if (!roomTask.isSuccessful() || roomTask.getResult() == null) {
                if (callback != null) callback.onComplete(false, roomTask.getException() == null ? "性別分組沒有寫入" : errorMessage(roomTask.getException()));
                return;
            }
            liveScore.get(Source.SERVER).addOnCompleteListener(liveTask -> {
                if (!liveTask.isSuccessful() || liveTask.getResult() == null) {
                    if (callback != null) callback.onComplete(false, liveTask.getException() == null ? "性別分組沒有寫入" : errorMessage(liveTask.getException()));
                    return;
                }
                DocumentSnapshot roomSnap = roomTask.getResult();
                DocumentSnapshot liveSnap = liveTask.getResult();
                Map<String, Object> rules = mapValue(roomSnap.get("rules"));
                long roomEpoch = longValue(rules.get("genderGroupingEpoch"));
                long liveEpoch = liveSnap.exists() ? longValue(liveSnap.get("genderGroupingEpoch")) : 0L;
                boolean enabled = liveEpoch > roomEpoch
                        ? enabledValue(liveSnap.get("genderGroupingEnabled"))
                        : enabledValue(rules.get("genderGroupingEnabled"));
                String offDate = liveEpoch > roomEpoch
                        ? textValue(liveSnap.get("genderGroupingOffDate"))
                        : textValue(rules.get("genderGroupingOffDate"));
                String today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Taipei")).toString();
                boolean active = enabled || today.isEmpty() || !today.equals(offDate);
                boolean nextEnabled = !active;
                String nextOffDate = nextEnabled ? "" : today;
                long nextEpoch = Math.max(roomEpoch, liveEpoch) + 1L;
                Map<String, Object> roomFields = new HashMap<>();
                roomFields.put("rules.genderGroupingEnabled", nextEnabled);
                roomFields.put("rules.genderGroupingOffDate", nextOffDate);
                roomFields.put("rules.genderGroupingEpoch", nextEpoch);
                room.update(roomFields);
                if (!liveSnap.exists()) {
                    if (callback != null) callback.onComplete(true, "已切換性別分組");
                    return;
                }
                Map<String, Object> gender = new HashMap<>();
                gender.put("genderGroupingEnabled", nextEnabled);
                gender.put("genderGroupingOffDate", nextOffDate);
                gender.put("genderGroupingEpoch", nextEpoch);
                liveScore.set(gender, SetOptions.merge())
                        .addOnSuccessListener(ignored -> liveScore.get(Source.SERVER).addOnCompleteListener(check -> {
                            DocumentSnapshot written = check.isSuccessful() ? check.getResult() : null;
                            boolean landed = written != null && longValue(written.get("genderGroupingEpoch")) == nextEpoch;
                            if (callback != null) callback.onComplete(landed, landed ? "已切換性別分組" : "性別分組沒有寫入");
                        }))
                        .addOnFailureListener(error -> {
                            if (callback != null) callback.onComplete(false, errorMessage(error));
                        });
            });
        });
    }

    private static boolean enabledValue(Object value) {
        return !(value instanceof Boolean) || (Boolean) value;
    }

    private static String textValue(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private static long longValue(Object value) {
        return value instanceof Number ? ((Number) value).longValue() : 0L;
    }

    private DocumentReference liveScoreReference(RemoteSessionStore.Session session) {
        return firestore.collection("badmintonRooms")
                .document(session.roomId)
                .collection("liveScore")
                .document("current");
    }

    private DocumentReference remoteControlReference(RemoteSessionStore.Session session) {
        return firestore.collection("badmintonRooms")
                .document(session.roomId)
                .collection("remoteControl")
                .document("current");
    }

    private static String successMessage(VolumeKeyInterpreter.Action action, ScoreReplay.Result result) {
        if (action == VolumeKeyInterpreter.Action.UNDO) return "已撤銷上一分 · " + scoreText(result);
        return (action == VolumeKeyInterpreter.Action.TEAM_A_PLUS ? "A隊 ＋1 · " : "B隊 ＋1 · ") + scoreText(result);
    }

    private static String scoreText(ScoreReplay.Result result) {
        return result.scores.get(0) + "：" + result.scores.get(1);
    }

    private static String errorMessage(Exception error) {
        Throwable cause = error;
        while (cause.getCause() != null && cause.getCause() != cause) cause = cause.getCause();
        String message = cause.getMessage();
        if (message == null || message.trim().isEmpty()) return "比分同步失敗，請確認網路連線";
        if (message.contains("PERMISSION_DENIED")) return "沒有比分同步權限";
        if (message.contains("UNAVAILABLE") || message.contains("network")) return "網路中斷，比分尚未送出";
        return message;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> mapValue(Object value) {
        return value instanceof Map ? (Map<String, Object>) value : new HashMap<>();
    }

    private static List<Integer> integerList(Object value) {
        List<Integer> result = new ArrayList<>();
        if (!(value instanceof List)) return result;
        for (Object item : (List<?>) value) {
            if (!(item instanceof Number)) continue;
            int team = ((Number) item).intValue();
            if (team == 0 || team == 1) result.add(team);
        }
        return result;
    }

    private static final class Request {
        final VolumeKeyInterpreter.Action action;
        final Callback callback;
        final long clientCreatedAt;
        final long inputLagMs;

        Request(VolumeKeyInterpreter.Action action, Callback callback, long clientCreatedAt, long inputAt) {
            this.action = action;
            this.callback = callback;
            this.clientCreatedAt = clientCreatedAt;
            this.inputLagMs = Math.max(0L, SystemClock.uptimeMillis() - inputAt);
        }
    }
}
