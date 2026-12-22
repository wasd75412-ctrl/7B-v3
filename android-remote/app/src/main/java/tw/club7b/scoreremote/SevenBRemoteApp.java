package tw.club7b.scoreremote;

import android.app.Application;

public final class SevenBRemoteApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        ErrorLog.install(this);
        YouTubeUploadScheduler.scheduleIfPending(this);
        new Thread(() -> {
            RecordingUploadStore.repairLargeFiles(this);
            InterruptedRecording.recover(this);
        }, "mp4-repair").start();
    }
}

