package app.tessera.journal;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.CancellationSignal;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;

// What only Android can do for the app: the theme, the daily copies and the reminder.
@CapacitorPlugin(name = "Shell", permissions = @Permission(alias = "notify", strings = Manifest.permission.POST_NOTIFICATIONS))
public class ShellPlugin extends Plugin {

    private static final int COPIES = 14;

    @PluginMethod
    public void setTheme(PluginCall call) {
        String theme = call.getString("name", "linen");
        if (!Arrays.asList(MainActivity.THEMES).contains(theme)) {
            call.reject("unknown theme");
            return;
        }
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).useTheme(theme);
            call.resolve();
        });
    }

    // oldest first: the date is in the name
    private File[] copies() {
        File folder = new File(getContext().getFilesDir(), "backups");
        folder.mkdirs();
        File[] files = folder.listFiles((dir, name) -> name.endsWith(".json"));
        Arrays.sort(files);
        return files;
    }

    // keeps today's copy of the journal, and the last two weeks of them
    @PluginMethod
    public void backup(PluginCall call) {
        try {
            String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            File folder = new File(getContext().getFilesDir(), "backups");
            folder.mkdirs();
            File part = new File(folder, "part.tmp");
            Files.write(part.toPath(), call.getString("json", "").getBytes(StandardCharsets.UTF_8));
            Files.move(part.toPath(), new File(folder, "journal-" + day + ".json").toPath(), StandardCopyOption.REPLACE_EXISTING);
            File[] files = copies();
            for (int i = 0; i < files.length - COPIES; i++) files[i].delete();
            call.resolve();
        } catch (IOException error) {
            call.reject("not copied", error);
        }
    }

    @PluginMethod
    public void latestBackup(PluginCall call) {
        File[] files = copies();
        JSObject out = new JSObject();
        try {
            if (files.length > 0) {
                out.put("json", new String(Files.readAllBytes(files[files.length - 1].toPath()), StandardCharsets.UTF_8));
            }
            call.resolve(out);
        } catch (IOException error) {
            call.reject("not read", error);
        }
    }

    private void answer(PluginCall call, boolean ok) {
        JSObject out = new JSObject();
        out.put("ok", ok);
        call.resolve(out);
    }

    @PluginMethod
    public void lockAvailable(PluginCall call) {
        answer(call, getContext().getSystemService(KeyguardManager.class).isDeviceSecure());
    }

    @PluginMethod
    public void fingerprintAvailable(PluginCall call) {
        boolean ok = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            BiometricManager finger = getContext().getSystemService(BiometricManager.class);
            ok = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? finger.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                : finger.canAuthenticate()) == BiometricManager.BIOMETRIC_SUCCESS;
        }
        answer(call, ok);
    }

    // a fingerprint alone, with a way back to Daybook's own PIN
    private void fingerprint(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            answer(call, false);
            return;
        }
        getActivity().runOnUiThread(() -> {
            BiometricPrompt.Builder prompt = new BiometricPrompt.Builder(getActivity())
                .setTitle(call.getString("title", "Daybook"))
                .setNegativeButton(call.getString("cancel", "cancel"), getActivity().getMainExecutor(), (dialog, which) -> answer(call, false));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) prompt.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
            prompt.build().authenticate(new CancellationSignal(), getActivity().getMainExecutor(), heard(call));
        });
    }

    private BiometricPrompt.AuthenticationCallback heard(PluginCall call) {
        return new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                answer(call, true);
            }

            @Override
            public void onAuthenticationError(int code, CharSequence message) {
                answer(call, false);
            }
        };
    }

    // a fingerprint for the lock, or (for a forgotten PIN) whatever already opens the phone
    @PluginMethod
    public void unlock(PluginCall call) {
        if (call.getBoolean("finger", false)) {
            fingerprint(call);
            return;
        }
        KeyguardManager guard = getContext().getSystemService(KeyguardManager.class);
        // with no screen lock left there is nothing to ask, and the journal must not be shut for good
        if (!guard.isDeviceSecure()) {
            answer(call, true);
            return;
        }
        String title = call.getString("title", "Daybook");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            startActivityForResult(call, guard.createConfirmDeviceCredentialIntent(title, null), "unlocked");
            return;
        }
        getActivity().runOnUiThread(() -> new BiometricPrompt.Builder(getActivity())
            .setTitle(title)
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL)
            .build()
            .authenticate(new CancellationSignal(), getActivity().getMainExecutor(), heard(call)));
    }

    @ActivityCallback
    private void unlocked(PluginCall call, ActivityResult result) {
        if (call != null) answer(call, result.getResultCode() == Activity.RESULT_OK);
    }

    // a locked journal shows nothing in the list of recent apps either
    @PluginMethod
    public void privacy(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getActivity().runOnUiThread(() -> getActivity().setRecentsScreenshotEnabled(!on));
        }
        call.resolve();
    }

    @PluginMethod
    public void allowNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState("notify") != PermissionState.GRANTED) {
            requestPermissionForAlias("notify", call, "answered");
        } else {
            answered(call);
        }
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        JSObject out = new JSObject();
        out.put("granted", getContext().getSystemService(NotificationManager.class).areNotificationsEnabled());
        call.resolve(out);
    }

    @PluginMethod
    public void setReminder(PluginCall call) {
        Context context = getContext();
        SharedPreferences.Editor saved = context.getSharedPreferences(Reminder.PREFS, Context.MODE_PRIVATE).edit();
        boolean on = call.getBoolean("on", false);
        saved.putBoolean("on", on)
            .putInt("hour", call.getInt("hour", 21))
            .putInt("minute", call.getInt("minute", 0))
            .putString("theme", call.getString("theme", "linen"));
        try {
            if (on) {
                JSArray lines = call.getArray("lines");
                JSArray cards = call.getArray("cards");
                for (int i = 0; i < lines.length(); i++) {
                    saved.putString("line" + i, lines.getString(i));
                    Files.write(new File(Reminder.folder(context), i + ".png").toPath(),
                        Base64.decode(cards.getString(i), Base64.DEFAULT));
                }
                saved.putInt("count", lines.length())
                    .putString("channel", call.getString("channel", "evening reminder"))
                    .putInt("accent", Color.parseColor(call.getString("accent", "#c68462")));
            }
            saved.commit();
            Reminder.schedule(context);
            call.resolve();
        } catch (Exception error) {
            call.reject("reminder not set", error);
        }
    }
}
