import { expect, it } from "vitest";
import { isPushService } from "./savePush";

it.each([
  ["https://fcm.googleapis.com/fcm/send/abc", true],
  ["https://updates.push.services.mozilla.com/wpush/v2/x", true],
  ["https://web.push.apple.com/x", true],
  ["https://wns2-by3p.notify.windows.com/w/?token=x", true],
  ["http://fcm.googleapis.com/x", false],
  ["https://evilfcm.googleapis.com.attacker.test/x", false],
  ["https://notfcm.googleapis.com.test/", false],
  ["https://169.254.169.254/latest", false],
  ["https://fcm.googleapis.com:8443/x", false],
  ["https://user@fcm.googleapis.com/example", false],
  ["nonsense", false],
])("%s -> %s", (url, ok) => expect(isPushService(url)).toBe(ok));
