package app.tessera.journal;

import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Arrays;

public class MainActivity extends BridgeActivity {

    static final String[] THEMES = { "linen", "matcha", "graphite", "clay", "walnut", "dusk" };
    // Themes that are gone. A phone that had one still has its home screen icon switched on.
    private static final String[] RETIRED = { "slate" };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShellPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(params);
        }
        applyTheme(savedTheme());
        // Capacitor queues a step during startup that shows every system bar again; this runs right after it
        new Handler(Looper.getMainLooper()).post(() -> applyTheme(savedTheme()));
    }

    @Override
    public void onResume() {
        super.onResume();
        hideStatusBar();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideStatusBar();
    }

    // The launcher icon changes only once the app is out of sight, so switching never closes it.
    @Override
    public void onStop() {
        super.onStop();
        String theme = savedTheme();
        PackageManager packages = getPackageManager();
        // turn the new icon on before the old ones off, so there is always one
        setIcon(packages, theme, PackageManager.COMPONENT_ENABLED_STATE_ENABLED);
        for (String other : THEMES) {
            if (!other.equals(theme)) setIcon(packages, other, PackageManager.COMPONENT_ENABLED_STATE_DISABLED);
        }
        for (String old : RETIRED) setIcon(packages, old, PackageManager.COMPONENT_ENABLED_STATE_DISABLED);
    }

    private void setIcon(PackageManager packages, String theme, int state) {
        ComponentName icon = new ComponentName(getPackageName(), getPackageName() + ".Icon_" + theme);
        if (packages.getComponentEnabledSetting(icon) != state) {
            packages.setComponentEnabledSetting(icon, state, PackageManager.DONT_KILL_APP);
        }
    }

    static String savedTheme(Context context) {
        String theme = context.getSharedPreferences("shell", MODE_PRIVATE).getString("theme", "linen");
        return Arrays.asList(THEMES).contains(theme) ? theme : "linen";
    }

    // the way into the app that carries the theme's icon
    static Intent entry(Context context) {
        return new Intent().setClassName(context, context.getPackageName() + ".Open_" + savedTheme(context));
    }

    private String savedTheme() {
        return savedTheme(this);
    }

    void useTheme(String theme) {
        getSharedPreferences("shell", MODE_PRIVATE).edit().putString("theme", theme).apply();
        applyTheme(theme);
    }

    // each theme's background
    static int color(String theme) {
        switch (theme) {
            case "matcha": return 0xFFD5DBC4;
            case "graphite": return 0xFF1B1917;
            case "clay": return 0xFFE3CDC0;
            case "walnut": return 0xFF241B16;
            case "dusk": return 0xFF1A1828;
            default: return 0xFFECE5D8;
        }
    }

    private void applyTheme(String theme) {
        int color = color(theme);
        int splash;
        switch (theme) {
            case "matcha": splash = R.style.Splash_Matcha; break;
            case "graphite": splash = R.style.Splash_Graphite; break;
            case "clay": splash = R.style.Splash_Clay; break;
            case "walnut": splash = R.style.Splash_Walnut; break;
            case "dusk": splash = R.style.Splash_Dusk; break;
            default: splash = R.style.Splash_Linen;
        }
        getWindow().setBackgroundDrawable(new ColorDrawable(color));
        // the web view is white until the page has drawn
        getBridge().getWebView().setBackgroundColor(color);
        // the next launch starts on this theme's color
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) getSplashScreen().setSplashScreenTheme(splash);
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightNavigationBars(!theme.equals("graphite") && !theme.equals("walnut") && !theme.equals("dusk"));
        hideStatusBar();
        dressRecents(theme, color);
    }

    // the icon over the app in the list of open apps follows the theme at once
    @SuppressWarnings("deprecation")
    private void dressRecents(String theme, int color) {
        int icon;
        switch (theme) {
            case "matcha": icon = R.mipmap.ic_launcher_matcha; break;
            case "graphite": icon = R.mipmap.ic_launcher_graphite; break;
            case "clay": icon = R.mipmap.ic_launcher_clay; break;
            case "walnut": icon = R.mipmap.ic_launcher_walnut; break;
            case "dusk": icon = R.mipmap.ic_launcher_dusk; break;
            default: icon = R.mipmap.ic_launcher_linen;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            setTaskDescription(new ActivityManager.TaskDescription.Builder()
                .setLabel(getString(R.string.app_name)).setIcon(icon).setPrimaryColor(color).build());
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            setTaskDescription(new ActivityManager.TaskDescription(getString(R.string.app_name), icon, color));
        }
    }

    private void hideStatusBar() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        // a swipe from the top still shows it for a moment
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.statusBars());
        bars.show(WindowInsetsCompat.Type.navigationBars());
    }
}
