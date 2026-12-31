package app.tessera.journal;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Arrays;

// Lets the app tell Android which theme is in use.
@CapacitorPlugin(name = "Shell")
public class ShellPlugin extends Plugin {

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
}
