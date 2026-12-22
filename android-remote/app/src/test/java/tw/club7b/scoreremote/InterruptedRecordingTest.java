package tw.club7b.scoreremote;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.Test;

public final class InterruptedRecordingTest {
    @Test public void readsTheTaipeiStartFromTheBroadcastFileName() {
        long start = InterruptedRecording.startFromName("7B-轉播-20261222-013832.mp4");
        long expected = LocalDateTime.of(2026, 12, 22, 1, 38, 32)
                .atZone(RecordingTimeline.TAIPEI).toInstant().toEpochMilli();
        assertEquals(expected, start);
        assertEquals(0L, InterruptedRecording.startFromName("other.mp4"));
    }

    @Test public void rebuildsTheWallClockEndFromVideoDurationAndPauses() {
        List<long[]> pauses = Arrays.asList(new long[] {1_000L, 4_000L}, new long[] {8_000L, 10_000L});
        assertEquals(5_000L, InterruptedRecording.pauseMillis(pauses));
        assertEquals(45_000L, InterruptedRecording.recoveredEndMs(10_000L, 30_000L, pauses));
        assertEquals(0L, InterruptedRecording.recoveredEndMs(10_000L, 0L, pauses));
    }

    @Test public void closesAnOpenPauseWhenTheCrashHappenedWhilePaused() {
        InterruptedRecording.Session session = new InterruptedRecording.Session();
        session.paused = true;
        session.pauseStartedAt = 20_000L;
        session.pauses.add(new long[] {5_000L, 8_000L});
        List<long[]> pauses = InterruptedRecording.closedPauses(session, 26_000L);
        assertEquals(2, pauses.size());
        assertEquals(20_000L, pauses.get(1)[0]);
        assertEquals(26_000L, pauses.get(1)[1]);
    }

    @Test public void skipsFilesAlreadyQueuedByUriOrNearbyStartTime() {
        RecordingUploadStore.Entry entry = new RecordingUploadStore.Entry();
        entry.uri = "content://media/external/video/media/9";
        entry.startMs = 50_000L;
        List<RecordingUploadStore.Entry> entries = new ArrayList<>();
        entries.add(entry);
        assertTrue(InterruptedRecording.alreadyQueued(entries, entry.uri, 1L));
        assertTrue(InterruptedRecording.alreadyQueued(entries, "content://other", 51_500L));
        assertFalse(InterruptedRecording.alreadyQueued(entries, "content://other", 80_000L));
    }

    @Test public void leavesTheFileThatIsStillRecordingAlone() {
        assertTrue(InterruptedRecording.skipActiveFile(true, "content://active", "content://active", false));
        assertTrue(InterruptedRecording.skipActiveFile(true, "content://active", "content://other", true));
        assertFalse(InterruptedRecording.skipActiveFile(true, "content://active", "content://old", false));
        assertFalse(InterruptedRecording.skipActiveFile(false, "content://active", "content://active", true));
    }
}
