// What only Android can do for the app; nothing on the PC.
import { Capacitor, registerPlugin } from '@capacitor/core';

export const phone = Capacitor.isNativePlatform() ? registerPlugin('Shell') : null;
