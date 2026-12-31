package app.tessera.journal;

import android.app.Activity;
import android.app.ActivityOptions;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.window.SplashScreen;

// The home screen icons open this, and this opens the app. The app's own task therefore never
// belongs to an icon, so switching icons for a new theme leaves the app running. It is see-through
// and unanimated, so all that shows is the app's own launch screen.
public class Launcher extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ActivityOptions options = ActivityOptions.makeCustomAnimation(this, 0, 0);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            options.setSplashScreenStyle(SplashScreen.SPLASH_SCREEN_STYLE_SOLID_COLOR);
        }
        Intent app = new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        startActivity(app, options.toBundle());
        finish();
        overridePendingTransition(0, 0);
    }
}
