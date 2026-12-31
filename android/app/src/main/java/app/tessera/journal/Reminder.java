package app.tessera.journal;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import java.io.File;
import java.util.Calendar;

// One quiet note a day. The app hands over the time, the lines and a drawn card for each.
public class Reminder extends BroadcastReceiver {

    static final String PREFS = "reminder";
    private static final String REMIND = "app.tessera.journal.REMIND";
    // Android keeps a channel's first sound for good, so a new sound needs a new name here
    private static final String CHANNEL = "evening-pond";

    static File folder(Context context) {
        File folder = new File(context.getFilesDir(), "reminder");
        folder.mkdirs();
        return folder;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (REMIND.equals(intent.getAction())) show(context);
        schedule(context);
    }

    // sets the next one, or clears it when the reminder is off
    static void schedule(Context context) {
        SharedPreferences saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent remind = PendingIntent.getBroadcast(context, 0,
            new Intent(context, Reminder.class).setAction(REMIND),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        alarms.cancel(remind);
        if (!saved.getBoolean("on", false)) return;

        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, saved.getInt("hour", 21));
        next.set(Calendar.MINUTE, saved.getInt("minute", 0));
        next.set(Calendar.SECOND, 0);
        // the margin keeps the one just shown from being set again for the same minute
        if (next.getTimeInMillis() <= System.currentTimeMillis() + 30_000) next.add(Calendar.DAY_OF_YEAR, 1);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarms.canScheduleExactAlarms()) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), remind);
        } else {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), remind);
        }
    }

    private static void show(Context context) {
        SharedPreferences saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!saved.getBoolean("on", false)) return;
        NotificationManager notes = context.getSystemService(NotificationManager.class);

        // the default importance: it sounds once and waits in the tray, without popping over anything
        NotificationChannel channel = new NotificationChannel(CHANNEL, saved.getString("channel", "evening reminder"),
            NotificationManager.IMPORTANCE_DEFAULT);
        channel.setSound(Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.daybook_chime),
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        notes.deleteNotificationChannel("evening");
        notes.deleteNotificationChannel("evening-kalimba");
        notes.createNotificationChannel(channel);

        // a different line each day
        int day = Calendar.getInstance().get(Calendar.DAY_OF_YEAR);
        int count = Math.max(1, saved.getInt("count", 1));
        String line = saved.getString("line" + day % count, "how was today?");
        Bitmap card = BitmapFactory.decodeFile(new File(folder(context), day % count + ".png").getPath());

        String theme = saved.getString("theme", "linen");
        int icon = theme.equals("graphite") ? R.mipmap.ic_launcher_graphite
            : theme.equals("matcha") ? R.mipmap.ic_launcher_matcha : R.mipmap.ic_launcher_linen;
        PendingIntent open = PendingIntent.getActivity(context, 0,
            new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder note = new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_daybook)
            .setColor(saved.getInt("accent", 0xFFC68462))
            .setContentTitle("daybook")
            .setContentText(line)
            .setLargeIcon(bitmap(context, icon))
            .setContentIntent(open)
            .setAutoCancel(true);
        if (card != null) {
            note.setStyle(new Notification.BigPictureStyle().bigPicture(card).bigLargeIcon((Bitmap) null).setSummaryText(line));
        }
        notes.notify(1, note.build());
    }

    // the launcher icon is drawn in layers, so it has to be painted into a picture
    private static Bitmap bitmap(Context context, int id) {
        Drawable drawable = context.getDrawable(id);
        Bitmap picture = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888);
        drawable.setBounds(0, 0, 192, 192);
        drawable.draw(new Canvas(picture));
        return picture;
    }
}
