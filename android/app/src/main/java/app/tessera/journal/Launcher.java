package app.tessera.journal;

import android.app.Activity;
import android.content.Intent;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;

// The home screen icons open this, and this opens the app. The app's own task therefore never
// belongs to an icon, so switching icons for a new theme leaves the app running.
//
// It is also the launch screen: one plain sheet of the theme's color with the status bar already
// gone. Android's own launch screen always keeps the status bar, so the app turns that one off.
public class Launcher extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String theme = getSharedPreferences("shell", MODE_PRIVATE).getString("theme", "linen");
        getWindow().setBackgroundDrawable(new ColorDrawable(MainActivity.color(theme)));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(params);
        }
        setContentView(new View(this));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) getWindow().getInsetsController().hide(WindowInsets.Type.statusBars());

        // in case focus never comes
        new Handler(Looper.getMainLooper()).postDelayed(this::open, 500);
    }

    // the sheet is on screen before the app starts, so the app's loading happens behind it
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) getWindow().getDecorView().postOnAnimation(this::open);
    }

    private boolean opened;

    private void open() {
        if (opened || isFinishing()) return;
        opened = true;
        startActivity(new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION));
        overridePendingTransition(0, 0);
        // in case the app was already in front and this is never covered
        new Handler(Looper.getMainLooper()).postDelayed(this::finish, 3000);
    }

    // the app has drawn over this
    @Override
    protected void onStop() {
        super.onStop();
        finish();
    }
}
