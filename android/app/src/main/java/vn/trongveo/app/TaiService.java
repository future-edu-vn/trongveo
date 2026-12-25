package vn.trongveo.app;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.os.*;

/** Giữ ứng dụng sống khi đang tải và hiện tiến độ. */
public class TaiService extends Service {
    static volatile boolean chay;
    static void cap(int n, int pt, String ten) {
        Context c = Cau.ctx; NotificationManager m = c.getSystemService(NotificationManager.class); if (n == 0) { if (chay) c.stopService(new Intent(c, TaiService.class)); return; }
        if (!chay) { chay = true; try { c.startForegroundService(new Intent(c, TaiService.class)); } catch (RuntimeException e) { chay = false; return; } } else m.notify(2, tb(c, n, pt, ten));
    }
    private static Notification tb(Context c, int n, int pt, String ten) { return new Notification.Builder(c, "tai").setSmallIcon(R.drawable.ic_tb).setContentTitle(n > 1 ? "Đang tải " + n + " tệp" : "Đang tải nhạc").setContentText(ten).setProgress(100, Math.max(0, pt), pt < 0).setOngoing(true).setOnlyAlertOnce(true).setContentIntent(PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)).build(); }
    @Override public int onStartCommand(Intent i, int f, int id) { getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("tai", "Tải nhạc", NotificationManager.IMPORTANCE_LOW)); Notification n = tb(this, 1, -1, ""); if (Build.VERSION.SDK_INT >= 29) startForeground(2, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC); else startForeground(2, n); return START_NOT_STICKY; }
    public void onTimeout(int id, int type) { stopSelf(); }
    @Override public void onDestroy() { chay = false; super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
