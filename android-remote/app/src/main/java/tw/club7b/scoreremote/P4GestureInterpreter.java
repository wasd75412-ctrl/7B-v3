package tw.club7b.scoreremote;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;

import java.util.Locale;

final class P4GestureInterpreter {
    static final float SWIPE_SLOP_DP = 56f;

    private static final long DUPLICATE_ACTION_MS = 150L;
    static final long VOLUME_BURST_MS = 550L;
    static final long VOLUME_CLICK_MS = 420L;

    private boolean tracking;
    private boolean touched;
    private boolean moved;
    private boolean emitted;
    private boolean genderZone;
    private float startX;
    private float startY;
    private float lastX;
    private float lastY;
    private long lastActionAt = Long.MIN_VALUE;
    private VolumeKeyInterpreter.Action lastAction = VolumeKeyInterpreter.Action.NONE;
    private int burstKey = -1;
    private long burstAt = Long.MIN_VALUE;
    private boolean burstActed;

    boolean isP4Event(MotionEvent event) {
        return event != null && isP4Name(deviceName(event));
    }

    static boolean isP4Name(String deviceName) {
        if (deviceName == null) return false;
        String normalized = deviceName.trim().toUpperCase(Locale.ROOT);
        return normalized.equals("P4") || normalized.startsWith("P4 ");
    }

    // P4 key 5 alternates between volume up and volume down on every press.
    static boolean isOfficialStartKey(String deviceName, int keyCode) {
        return isOfficialStartKey(deviceName, keyCode, false);
    }

    // After another phone steals the HID link, the consumer-control interface can return without
    // the P4 name while the touchpad is still P4. Those volume keys are still the start button.
    static boolean isOfficialStartKey(String deviceName, int keyCode, boolean p4Connected) {
        boolean volume = keyCode == KeyEvent.KEYCODE_VOLUME_DOWN || keyCode == KeyEvent.KEYCODE_VOLUME_UP;
        if (!volume) return false;
        return isP4Name(deviceName) || p4Connected;
    }

    // The lower side key reports AC Home, not media play/pause.
    static boolean isGenderGroupingKey(int keyCode) {
        return keyCode == KeyEvent.KEYCODE_HOME;
    }

    // Samsung delivers this pill as Home and can hide the P4 device name.
    static boolean isRemoteHomePress(KeyEvent event) {
        if (event == null || event.getAction() != KeyEvent.ACTION_DOWN || event.getRepeatCount() != 0) return false;
        if (!isGenderGroupingKey(event.getKeyCode()) || !p4Connected()) return false;
        android.view.InputDevice device = event.getDevice();
        return device == null || !PhoneKeySource.isBuiltIn(device);
    }

    static boolean p4Connected() {
        try {
            int[] ids = android.view.InputDevice.getDeviceIds();
            if (ids == null) return false;
            for (int id : ids) {
                android.view.InputDevice device = android.view.InputDevice.getDevice(id);
                if (device != null && isP4Name(device.getName())) return true;
            }
        } catch (RuntimeException ignored) {
            return false;
        }
        return false;
    }

    VolumeKeyInterpreter.Action onTouchEvent(MotionEvent event, float density) {
        if (event == null) return VolumeKeyInterpreter.Action.NONE;
        boolean fromP4 = isP4Name(deviceName(event));
        if (!fromP4 && !tracking) return VolumeKeyInterpreter.Action.NONE;
        float slop = SWIPE_SLOP_DP * Math.max(1f, density);
        int action = event.getActionMasked();
        // A focused WebView can consume the pointer-down and leave only the moves.
        boolean move = action == MotionEvent.ACTION_MOVE || action == MotionEvent.ACTION_HOVER_MOVE;
        if (action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_POINTER_DOWN
                || action == MotionEvent.ACTION_HOVER_ENTER || (move && !tracking)) {
            begin(event.getX(), event.getY(), action != MotionEvent.ACTION_HOVER_ENTER && action != MotionEvent.ACTION_HOVER_MOVE);
            if (touched) genderZone = isGenderZone(event);
            if (!move) return VolumeKeyInterpreter.Action.NONE;
        }
        if (!tracking) return VolumeKeyInterpreter.Action.NONE;
        if (action == MotionEvent.ACTION_MOVE || action == MotionEvent.ACTION_HOVER_MOVE) {
            for (int index = 0; index < event.getHistorySize(); index++) {
                notePoint(event.getHistoricalX(index), event.getHistoricalY(index), slop);
            }
            notePoint(event.getX(), event.getY(), slop);
            return emitOnceMoved(event.getEventTime());
        }
        if (action != MotionEvent.ACTION_UP && action != MotionEvent.ACTION_POINTER_UP
                && action != MotionEvent.ACTION_HOVER_EXIT && action != MotionEvent.ACTION_CANCEL) {
            return VolumeKeyInterpreter.Action.NONE;
        }
        return finish(action == MotionEvent.ACTION_CANCEL, event.getEventTime());
    }

    boolean isTracking() {
        return tracking;
    }

    boolean hasMoved() {
        return moved;
    }

    static long settleDelay(boolean moved) {
        return moved ? 120L : 700L;
    }

    // 1 toggles gender, 0 swallows the hold, -1 is a separate button.
    // Long-press up sends volume while the pad is held. The bottom-right start button sends
    // volume without holding the pad.
    int onHeldVolume(int keyCode) {
        if (!tracking) return -1;
        boolean gender = keyCode == KeyEvent.KEYCODE_VOLUME_UP && !moved && !emitted;
        emitted = true;
        tracking = false;
        touched = false;
        moved = false;
        genderZone = false;
        return gender ? 1 : 0;
    }

    // A held orange key repeats the same volume code. One click of the bottom-right button does not.
    // -1 wait and start, 1 toggle gender, 0 swallow.
    int classifyVolumeTap(int keyCode, long now) {
        boolean burst = burstKey == keyCode && now >= burstAt && now - burstAt <= VOLUME_BURST_MS;
        burstKey = keyCode;
        burstAt = now;
        if (!burst) {
            burstActed = false;
            return -1;
        }
        if (burstActed) return 0;
        burstActed = true;
        return keyCode == KeyEvent.KEYCODE_VOLUME_UP ? 1 : 0;
    }

    VolumeKeyInterpreter.Action finishTracking(long eventTime) {
        if (!tracking) return VolumeKeyInterpreter.Action.NONE;
        return finish(false, eventTime);
    }

    void begin(float x, float y, boolean touch) {
        if (!tracking) {
            tracking = true;
            touched = false;
            moved = false;
            emitted = false;
            genderZone = false;
            startX = lastX = x;
            startY = lastY = y;
        }
        if (touch) touched = true;
    }

    // P4 plays each swipe as a fixed ~160 ms animation; its direction is clear long before the
    // release, so the action fires as soon as the swipe passes the slop.
    VolumeKeyInterpreter.Action emitOnceMoved(long eventTime) {
        if (!moved || emitted) return VolumeKeyInterpreter.Action.NONE;
        emitted = true;
        return deliver(classify(lastX - startX, lastY - startY, true), eventTime);
    }

    private VolumeKeyInterpreter.Action finish(boolean canceled, long eventTime) {
        boolean didMove = moved;
        boolean alreadyEmitted = emitted;
        float dx = lastX - startX;
        float dy = lastY - startY;
        boolean pressed = touched;
        tracking = false;
        touched = false;
        moved = false;
        emitted = false;
        if (alreadyEmitted) return VolumeKeyInterpreter.Action.NONE;
        if (!didMove && (!pressed || canceled)) return VolumeKeyInterpreter.Action.NONE;
        return deliver(classify(dx, dy, didMove, genderZone), eventTime);
    }

    private VolumeKeyInterpreter.Action deliver(VolumeKeyInterpreter.Action resolved, long eventTime) {
        if (resolved == lastAction && eventTime >= lastActionAt && eventTime - lastActionAt < DUPLICATE_ACTION_MS) {
            return VolumeKeyInterpreter.Action.NONE;
        }
        lastAction = resolved;
        lastActionAt = eventTime;
        return resolved;
    }

    void notePoint(float x, float y, float slop) {
        if (isReleaseReset(x, y, startX, startY)) return;
        lastX = x;
        lastY = y;
        if (Math.hypot(x - startX, y - startY) >= slop) moved = true;
    }

    static boolean isGenderZone(float x, float y, float maxX, float maxY) {
        return maxX > 1f && maxY > 1f && x <= maxX * 0.30f && y >= maxY * 0.70f;
    }

    private static boolean isGenderZone(MotionEvent event) {
        return isGenderZone(event.getX(), event.getY(), axisMax(event, MotionEvent.AXIS_X), axisMax(event, MotionEvent.AXIS_Y));
    }

    private static float axisMax(MotionEvent event, int axis) {
        InputDevice device = event.getDevice();
        if (device == null) return 0f;
        InputDevice.MotionRange range = device.getMotionRange(axis, event.getSource());
        if (range == null) range = device.getMotionRange(axis);
        return range == null ? 0f : range.getMax();
    }

    static boolean isReleaseReset(float x, float y, float startX, float startY) {
        return x <= 1f && y <= 1f && (startX > 1f || startY > 1f);
    }

    static VolumeKeyInterpreter.Action classify(float dx, float dy, boolean moved) {
        return classify(dx, dy, moved, false);
    }

    // A tap in the lower-left of the pad toggles gender. A swipe from there still scores.
    static VolumeKeyInterpreter.Action classify(float dx, float dy, boolean moved, boolean genderZone) {
        if (!moved) return genderZone ? VolumeKeyInterpreter.Action.TOGGLE_GENDER : VolumeKeyInterpreter.Action.UNDO;
        if (Math.abs(dy) >= Math.abs(dx)) {
            return dy >= 0f
                    ? VolumeKeyInterpreter.Action.TEAM_A_PLUS
                    : VolumeKeyInterpreter.Action.TEAM_B_PLUS;
        }
        return dx >= 0f
                ? VolumeKeyInterpreter.Action.USE_SHUTTLE
                : VolumeKeyInterpreter.Action.RETURN_SHUTTLE;
    }

    private static String deviceName(MotionEvent event) {
        InputDevice device = event.getDevice();
        return device == null ? null : device.getName();
    }
}
