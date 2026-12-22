package tw.club7b.scoreremote;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.util.Log;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Recovers gallery clips left behind when recording dies before CameraX can queue them. */
final class InterruptedRecording {
    static final String FILE_PREFIX = "7B-轉播-";
    static final long START_SLACK_MS = 2_000L;
    private static final String PREFS = "interrupted_recording";
    private static final String KEY_CURRENT = "current";
    private static final String KEY_LEFTOVERS = "leftovers";
    private static final DateTimeFormatter FILE_STAMP =
            DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss", Locale.TAIWAN);
    private static final AtomicBoolean RUNNING = new AtomicBoolean(false);
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    static final class Session {
        String uri = "";
        String displayName = "";
        String roomId = "";
        long startMs;
        long pauseStartedAt;
        boolean paused;
        List<long[]> pauses = new ArrayList<>();
    }

    private InterruptedRecording() { }

    static void recoverAsync(Context context) {
        Context app = context.getApplicationContext();
        EXECUTOR.execute(() -> recover(app));
    }

    static synchronized void prepare(Context context, String displayName, long capturedAt, String roomId) {
        Session previous = readCurrent(context);
        if (previous != null && previous.startMs > 0L) rememberLeftover(context, previous);
        Session session = new Session();
        session.displayName = displayName == null ? "" : displayName;
        session.roomId = roomId == null ? "" : roomId;
        session.startMs = capturedAt;
        writeCurrent(context, session);
    }

    static synchronized void begin(Context context, Uri uri, String displayName, long startMs, String roomId) {
        Session session = readCurrent(context);
        if (session == null) session = new Session();
        if (uri != null && !Uri.EMPTY.equals(uri)) session.uri = uri.toString();
        if (displayName != null && !displayName.isEmpty()) session.displayName = displayName;
        if (roomId != null && !roomId.isEmpty()) session.roomId = roomId;
        if (startMs > 0L) session.startMs = startMs;
        session.paused = false;
        session.pauseStartedAt = 0L;
        session.pauses = new ArrayList<>();
        writeCurrent(context, session);
    }

    static synchronized void saveProgress(Context context, List<long[]> pauses, boolean paused, long pauseStartedAt) {
        Session session = readCurrent(context);
        if (session == null) return;
        session.pauses = copyPauses(pauses);
        session.paused = paused;
        session.pauseStartedAt = paused ? pauseStartedAt : 0L;
        writeCurrent(context, session);
    }

    static synchronized void clearQueued(Context context, Uri uri, long startMs) {
        String uriText = uri == null || Uri.EMPTY.equals(uri) ? "" : uri.toString();
        Session current = readCurrent(context);
        if (current != null && matches(current, uriText, startMs)) writeCurrent(context, null);
        List<Session> leftovers = readLeftovers(context);
        boolean changed = false;
        for (int i = leftovers.size() - 1; i >= 0; i--) {
            if (!matches(leftovers.get(i), uriText, startMs)) continue;
            leftovers.remove(i);
            changed = true;
        }
        if (changed) writeLeftovers(context, leftovers);
    }

    static void recover(Context context) {
        if (!RUNNING.compareAndSet(false, true)) return;
        Context app = context.getApplicationContext();
        try {
            boolean queued = false;
            boolean recordingOpen = LoopCameraActivity.isRecordingSessionOpen();
            Session current = readCurrent(app);
            for (Session session : pendingSessions(app)) {
                if (recordingOpen && current != null && sameSession(current, session)) continue;
                queued |= recoverSession(app, session, null);
            }
            queued |= scanGallery(app);
            if (queued) YouTubeUploadScheduler.scheduleIfPending(app);
        } catch (RuntimeException error) {
            Log.w("7BRecording", "Unable to recover interrupted recordings", error);
            ErrorLog.record(app, "recording", "中斷錄影救回失敗", error);
        } finally {
            RUNNING.set(false);
        }
    }

    static long startFromName(String displayName) {
        if (displayName == null) return 0L;
        String name = displayName.trim();
        if (!name.startsWith(FILE_PREFIX) || !name.endsWith(".mp4")) return 0L;
        String stamp = name.substring(FILE_PREFIX.length(), name.length() - 4);
        try {
            return LocalDateTime.parse(stamp, FILE_STAMP).atZone(RecordingTimeline.TAIPEI).toInstant().toEpochMilli();
        } catch (RuntimeException invalid) {
            return 0L;
        }
    }

    static long recoveredEndMs(long startMs, long durationMs, List<long[]> pauses) {
        if (startMs <= 0L || durationMs <= 0L) return 0L;
        return startMs + durationMs + pauseMillis(pauses);
    }

    static long pauseMillis(List<long[]> pauses) {
        long total = 0L;
        if (pauses == null) return 0L;
        for (long[] pause : pauses) {
            if (pause == null || pause.length < 2 || pause[1] <= pause[0]) continue;
            total += pause[1] - pause[0];
        }
        return total;
    }

    static List<long[]> closedPauses(Session session, long endMs) {
        List<long[]> pauses = copyPauses(session == null ? null : session.pauses);
        if (session != null && session.paused && session.pauseStartedAt > 0L && endMs > session.pauseStartedAt) {
            pauses.add(new long[] {session.pauseStartedAt, endMs});
        }
        return pauses;
    }

    static boolean alreadyQueued(List<RecordingUploadStore.Entry> entries, String uri, long startMs) {
        if (entries == null) return false;
        for (RecordingUploadStore.Entry entry : entries) {
            if (uri != null && !uri.isEmpty() && uri.equals(entry.uri)) return true;
            if (startMs > 0L && Math.abs(entry.startMs - startMs) <= START_SLACK_MS) return true;
        }
        return false;
    }

    static boolean skipActiveFile(boolean recordingOpen, String activeUri, String candidateUri, boolean pending) {
        if (!recordingOpen) return false;
        if (activeUri != null && !activeUri.isEmpty() && activeUri.equals(candidateUri)) return true;
        return pending;
    }

    static boolean recentEnough(long startMs, long nowMs) {
        return startMs > 0L && startMs >= nowMs - RecordingUploadStore.TIMELINE_REFRESH_MS
                && startMs <= nowMs + 180_000L;
    }

    private static boolean recoverSession(Context app, Session session, GalleryClip clip) {
        if (session == null) return false;
        GalleryClip found = clip != null ? clip : findClip(app, session);
        if (found == null) return false;
        if (alreadyQueued(RecordingUploadStore.all(app), found.uri, session.startMs > 0L ? session.startMs : found.startMs)) {
            clearQueued(app, Uri.parse(found.uri), session.startMs);
            return false;
        }
        return queueClip(app, found, session);
    }

    private static boolean scanGallery(Context app) {
        boolean queued = false;
        Session current = readCurrent(app);
        String activeUri = current == null ? "" : current.uri;
        boolean recordingOpen = LoopCameraActivity.isRecordingSessionOpen();
        for (GalleryClip clip : listGallery(app)) {
            if (skipActiveFile(recordingOpen, activeUri, clip.uri, clip.pending)) continue;
            Session session = sessionFor(app, clip);
            if (recoverSession(app, session, clip)) queued = true;
        }
        return queued;
    }

    private static boolean queueClip(Context app, GalleryClip clip, Session session) {
        try {
            publishPending(app, clip);
            repairLargeIndex(app, clip.uri);
            long durationMs = clipDurationMs(app, clip);
            long startMs = chooseStart(session, clip);
            if (!recentEnough(startMs, System.currentTimeMillis())) return false;
            long pauseEndMs = clip.modifiedMs > 0L ? clip.modifiedMs : startMs + durationMs;
            List<long[]> pauses = closedPauses(session, pauseEndMs);
            long endMs = recoveredEndMs(startMs, durationMs, pauses);
            if (durationMs < RecordingUploadStore.MIN_DURATION_MS || endMs <= startMs) return false;
            String roomId = session != null && !session.roomId.isEmpty()
                    ? session.roomId : RemoteSessionStore.getSession(app).roomId;
            if (!RecordingUploadStore.add(app, Uri.parse(clip.uri), roomId, startMs, endMs, pauses)) return false;
            clearQueued(app, Uri.parse(clip.uri), startMs);
            Log.i("7BRecording", "Recovered interrupted recording " + clip.displayName);
            return true;
        } catch (Exception error) {
            Log.w("7BRecording", "Unable to recover recording " + clip.displayName, error);
            ErrorLog.record(app, "recording", "中斷錄影尚未救回", error);
            return false;
        }
    }

    private static long chooseStart(Session session, GalleryClip clip) {
        if (session != null && session.startMs > 0L) return session.startMs;
        if (clip.startMs > 0L) return clip.startMs;
        return startFromName(clip.displayName);
    }

    private static Session sessionFor(Context app, GalleryClip clip) {
        for (Session session : pendingSessions(app)) {
            if (matches(session, clip.uri, clip.startMs) || matchesName(session, clip.displayName)) return session;
        }
        Session session = new Session();
        session.uri = clip.uri;
        session.displayName = clip.displayName;
        session.startMs = clip.startMs > 0L ? clip.startMs : startFromName(clip.displayName);
        session.roomId = RemoteSessionStore.getSession(app).roomId;
        return session;
    }

    private static GalleryClip findClip(Context app, Session session) {
        if (session.uri != null && !session.uri.isEmpty()) {
            GalleryClip clip = clipFromUri(app, Uri.parse(session.uri));
            if (clip != null) return clip;
        }
        if (session.displayName == null || session.displayName.isEmpty()) return null;
        for (GalleryClip clip : listGallery(app)) {
            if (session.displayName.equals(clip.displayName)) return clip;
        }
        return null;
    }

    private static List<GalleryClip> listGallery(Context app) {
        List<GalleryClip> clips = new ArrayList<>();
        ContentResolver resolver = app.getContentResolver();
        String[] projection = projection();
        try (Cursor cursor = queryGallery(resolver, projection)) {
            if (cursor == null) return clips;
            while (cursor.moveToNext()) {
                GalleryClip clip = clipFromCursor(cursor);
                if (clip != null) clips.add(clip);
            }
        } catch (RuntimeException error) {
            Log.w("7BRecording", "Unable to list broadcast recordings", error);
        }
        return clips;
    }

    private static Cursor queryGallery(ContentResolver resolver, String[] projection) {
        Uri collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
        String selection = MediaStore.Video.Media.DISPLAY_NAME + " LIKE ?";
        String[] args = new String[] {FILE_PREFIX + "%"};
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Bundle query = new Bundle();
            query.putString(ContentResolver.QUERY_ARG_SQL_SELECTION, selection);
            query.putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, args);
            query.putInt(MediaStore.QUERY_ARG_MATCH_PENDING, MediaStore.MATCH_INCLUDE);
            return resolver.query(collection, projection, query, null);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            return resolver.query(MediaStore.setIncludePending(collection), projection, selection, args, null);
        }
        return resolver.query(collection, projection, selection, args, null);
    }

    private static GalleryClip clipFromUri(Context app, Uri uri) {
        try (Cursor cursor = app.getContentResolver().query(uri, projection(), null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) return clipFromCursor(cursor);
        } catch (RuntimeException ignored) { }
        try (ParcelFileDescriptor descriptor = app.getContentResolver().openFileDescriptor(uri, "r")) {
            if (descriptor == null || descriptor.getStatSize() <= 0L) return null;
            GalleryClip clip = new GalleryClip();
            clip.uri = uri.toString();
            clip.size = descriptor.getStatSize();
            return clip;
        } catch (Exception missing) {
            return null;
        }
    }

    private static GalleryClip clipFromCursor(Cursor cursor) {
        long id = longAt(cursor, MediaStore.Video.Media._ID);
        if (id <= 0L) return null;
        GalleryClip clip = new GalleryClip();
        clip.uri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, id).toString();
        clip.displayName = stringAt(cursor, MediaStore.Video.Media.DISPLAY_NAME);
        clip.startMs = longAt(cursor, MediaStore.Video.Media.DATE_TAKEN);
        clip.modifiedMs = longAt(cursor, MediaStore.Video.Media.DATE_MODIFIED) * 1000L;
        clip.durationMs = longAt(cursor, MediaStore.Video.Media.DURATION);
        clip.size = longAt(cursor, MediaStore.Video.Media.SIZE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            clip.pending = longAt(cursor, MediaStore.Video.Media.IS_PENDING) == 1L;
        }
        if (clip.startMs <= 0L) clip.startMs = startFromName(clip.displayName);
        return clip;
    }

    private static String[] projection() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            return new String[] {
                    MediaStore.Video.Media._ID, MediaStore.Video.Media.DISPLAY_NAME,
                    MediaStore.Video.Media.DATE_TAKEN, MediaStore.Video.Media.DATE_MODIFIED,
                    MediaStore.Video.Media.DURATION, MediaStore.Video.Media.SIZE,
                    MediaStore.Video.Media.IS_PENDING
            };
        }
        return new String[] {
                MediaStore.Video.Media._ID, MediaStore.Video.Media.DISPLAY_NAME,
                MediaStore.Video.Media.DATE_TAKEN, MediaStore.Video.Media.DATE_MODIFIED,
                MediaStore.Video.Media.DURATION, MediaStore.Video.Media.SIZE
        };
    }

    private static void publishPending(Context app, GalleryClip clip) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || !clip.pending) return;
        ContentValues values = new ContentValues();
        values.put(MediaStore.Video.Media.IS_PENDING, 0);
        if (clip.size > 0L) values.put(MediaStore.Video.Media.SIZE, clip.size);
        app.getContentResolver().update(Uri.parse(clip.uri), values, null, null);
        clip.pending = false;
    }

    private static void repairLargeIndex(Context app, String uri) {
        try {
            Uri parsed = Uri.parse(uri);
            long size = fileLength(app, parsed);
            if (size > 0xFFFFFFFFL) Mp4LargeOffsetRepair.repair(app.getContentResolver(), parsed);
        } catch (Exception error) {
            Log.w("7BRecording", "Unable to repair recovered recording index", error);
        }
    }

    private static long clipDurationMs(Context app, GalleryClip clip) {
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            retriever.setDataSource(app, Uri.parse(clip.uri));
            String value = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            long duration = value == null ? 0L : Long.parseLong(value);
            if (duration > 0L) return duration;
        } catch (Exception ignored) {
        } finally {
            try { retriever.release(); } catch (Exception ignored) { }
        }
        return clip.durationMs;
    }

    private static long fileLength(Context app, Uri uri) throws Exception {
        try (ParcelFileDescriptor descriptor = app.getContentResolver().openFileDescriptor(uri, "r")) {
            if (descriptor == null) return 0L;
            return descriptor.getStatSize();
        }
    }

    private static synchronized List<Session> pendingSessions(Context context) {
        List<Session> sessions = new ArrayList<>();
        Session current = readCurrent(context);
        if (current != null) sessions.add(current);
        sessions.addAll(readLeftovers(context));
        return sessions;
    }

    private static void rememberLeftover(Context context, Session session) {
        List<Session> leftovers = readLeftovers(context);
        leftovers.add(session);
        writeLeftovers(context, leftovers);
    }

    private static boolean matches(Session session, String uri, long startMs) {
        if (session == null) return false;
        if (uri != null && !uri.isEmpty() && uri.equals(session.uri)) return true;
        return startMs > 0L && session.startMs > 0L && Math.abs(session.startMs - startMs) <= START_SLACK_MS;
    }

    private static boolean sameSession(Session left, Session right) {
        if (left == right) return true;
        if (left == null || right == null) return false;
        if (!left.uri.isEmpty() && left.uri.equals(right.uri)) return true;
        if (!left.displayName.isEmpty() && left.displayName.equals(right.displayName)) return true;
        return left.startMs > 0L && right.startMs > 0L && Math.abs(left.startMs - right.startMs) <= START_SLACK_MS;
    }

    private static boolean matchesName(Session session, String displayName) {
        return session != null && displayName != null && !displayName.isEmpty()
                && displayName.equals(session.displayName);
    }

    private static Session readCurrent(Context context) {
        try {
            String raw = prefs(context).getString(KEY_CURRENT, "");
            if (raw == null || raw.isEmpty()) return null;
            return sessionFromJson(new JSONObject(raw));
        } catch (JSONException corrupted) {
            return null;
        }
    }

    private static void writeCurrent(Context context, Session session) {
        SharedPreferences.Editor editor = prefs(context).edit();
        if (session == null) editor.remove(KEY_CURRENT);
        else {
            try {
                editor.putString(KEY_CURRENT, sessionToJson(session).toString());
            } catch (JSONException ignored) {
                return;
            }
        }
        editor.commit();
    }

    private static List<Session> readLeftovers(Context context) {
        List<Session> sessions = new ArrayList<>();
        try {
            JSONArray array = new JSONArray(prefs(context).getString(KEY_LEFTOVERS, "[]"));
            for (int i = 0; i < array.length(); i++) {
                JSONObject json = array.optJSONObject(i);
                if (json != null) sessions.add(sessionFromJson(json));
            }
        } catch (JSONException corrupted) {
            sessions.clear();
        }
        return sessions;
    }

    private static void writeLeftovers(Context context, List<Session> sessions) {
        JSONArray array = new JSONArray();
        try {
            for (Session session : sessions) array.put(sessionToJson(session));
        } catch (JSONException ignored) {
            return;
        }
        prefs(context).edit().putString(KEY_LEFTOVERS, array.toString()).commit();
    }

    private static JSONObject sessionToJson(Session session) throws JSONException {
        JSONArray pauseArray = new JSONArray();
        for (long[] pause : session.pauses) pauseArray.put(new JSONArray().put(pause[0]).put(pause[1]));
        return new JSONObject()
                .put("uri", session.uri).put("displayName", session.displayName).put("roomId", session.roomId)
                .put("startMs", session.startMs).put("pauseStartedAt", session.pauseStartedAt)
                .put("paused", session.paused).put("pauses", pauseArray);
    }

    private static Session sessionFromJson(JSONObject json) {
        Session session = new Session();
        session.uri = json.optString("uri");
        session.displayName = json.optString("displayName");
        session.roomId = json.optString("roomId");
        session.startMs = json.optLong("startMs");
        session.pauseStartedAt = json.optLong("pauseStartedAt");
        session.paused = json.optBoolean("paused");
        JSONArray pauseArray = json.optJSONArray("pauses");
        if (pauseArray != null) {
            for (int i = 0; i < pauseArray.length(); i++) {
                JSONArray pause = pauseArray.optJSONArray(i);
                if (pause != null && pause.length() >= 2) session.pauses.add(new long[] {pause.optLong(0), pause.optLong(1)});
            }
        }
        return session;
    }

    private static List<long[]> copyPauses(List<long[]> pauses) {
        List<long[]> copy = new ArrayList<>();
        if (pauses == null) return copy;
        for (long[] pause : pauses) {
            if (pause != null && pause.length >= 2) copy.add(new long[] {pause[0], pause[1]});
        }
        return copy;
    }

    private static long longAt(Cursor cursor, String column) {
        int index = cursor.getColumnIndex(column);
        return index < 0 || cursor.isNull(index) ? 0L : cursor.getLong(index);
    }

    private static String stringAt(Cursor cursor, String column) {
        int index = cursor.getColumnIndex(column);
        return index < 0 || cursor.isNull(index) ? "" : cursor.getString(index);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static final class GalleryClip {
        String uri = "";
        String displayName = "";
        long startMs;
        long modifiedMs;
        long durationMs;
        long size;
        boolean pending;
    }
}
