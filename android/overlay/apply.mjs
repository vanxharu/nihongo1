// Copies the native additions (vocabulary widget + daily word notification) into the Android project
// that `bubblewrap update` generates, and registers them in AndroidManifest.xml.
// Usage (from android/): node overlay/apply.mjs
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const project = path.resolve(here, '..');
const twa = JSON.parse(fs.readFileSync(path.join(project, 'twa-manifest.json'), 'utf8'));

function copyDir(src, dst) {
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copyDir(s, d); }
    else fs.copyFileSync(s, d);
  }
}
copyDir(path.join(here, 'app'), path.join(project, 'app'));

// Illustrations: copy the web app's images for the words that have one (words.json flag) into assets/illus.
const words = JSON.parse(fs.readFileSync(path.join(here, 'app/src/main/assets/words.json'), 'utf8'));
const illusSrc = path.resolve(project, '../public/vocabulary-illustrations');
const illusDst = path.join(project, 'app/src/main/assets/illus');
fs.mkdirSync(illusDst, { recursive: true });
let copied = 0, missing = 0;
for (const row of words) {
  if (row[9] !== 1) continue;
  // row[10]: the file the web app uses (vocabularyIllustrations.json), not <id>.webp (old icon placeholders).
  const src = path.join(illusSrc, row[10]);
  if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(illusDst, `${row[0]}.webp`)); copied++; } else missing++;
}
console.log(`illustrations: ${copied} copied, ${missing} missing`);
const tiny = fs.readdirSync(illusDst).filter((f) => fs.statSync(path.join(illusDst, f)).size < 1500);
if (tiny.length) throw new Error(`${tiny.length} illustrations look like icon placeholders (<1.5 KB): ${tiny.slice(0, 5).join(', ')}`);
if (missing) throw new Error('illustrations listed in words.json are missing from public/vocabulary-illustrations');

const pkgDir = path.join(project, 'app/src/main/java', ...twa.packageId.split('.'));
const hostFile = path.join(pkgDir, 'BuildConfigHost.java');
fs.writeFileSync(hostFile, fs.readFileSync(hostFile, 'utf8').replace('__TWA_HOST__', twa.host));

// First start on Android 13+: ask for the notification permission before the web page opens (it would cover the question).
const launcherFile = path.join(pkgDir, 'LauncherActivity.java');
const launcher = fs.readFileSync(launcherFile, 'utf8');
if (!launcher.includes('takeNotificationQuestion')) {
  const patched = launcher.replace(/(public class LauncherActivity\s+extends [\w.]+\s*\{)/, `$1
    private boolean waitingForAnswer;

    @Override
    protected boolean shouldLaunchImmediately() {
        waitingForAnswer = Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED
                && Prefs.takeNotificationQuestion(this);
        if (waitingForAnswer) requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 7);
        return !waitingForAnswer;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (waitingForAnswer) { waitingForAnswer = false; launchTwa(); }
    }
`);
  if (patched === launcher) throw new Error('LauncherActivity.java: class declaration not found');
  fs.writeFileSync(launcherFile, patched);
}

const manifestPath = path.join(project, 'app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
if (manifest.includes('VocabWidgetProvider')) {
  console.log('AndroidManifest.xml already patched');
} else {
  const permissions = ['android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.POST_NOTIFICATIONS']
    .filter((p) => !manifest.includes(`"${p}"`))
    .map((p) => `    <uses-permission android:name="${p}" />\n`).join('');
  manifest = manifest.replace(/(<application[\s>])/, `${permissions}$1`);
  const components = `
        <!-- PokoNihongo: "Từ vựng hôm nay" home-screen widget -->
        <receiver android:name=".VocabWidgetProvider" android:exported="false" android:label="@string/widget_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="app.nihongo.study.widget.NEXT" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/vocab_widget_info" />
        </receiver>
        <!-- PokoNihongo: daily vocabulary notification (20:00) -->
        <receiver android:name=".DailyWord" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
            </intent-filter>
        </receiver>
        <!-- PokoNihongo: widget + notification settings (also the widget's configuration screen) -->
        <activity android:name=".SettingsActivity" android:exported="true" android:label="@string/settings_title"
            android:configChanges="orientation|screenSize|smallestScreenSize|screenLayout|keyboardHidden"
            android:theme="@android:style/Theme.Material.NoActionBar">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_CONFIGURE" />
            </intent-filter>
        </activity>
        <provider android:name=".DailyWordInit" android:authorities="${twa.packageId}.dailywordinit" android:exported="false" />
`;
  if (!manifest.includes('</application>')) throw new Error('</application> not found in AndroidManifest.xml');
  manifest = manifest.replace('</application>', `${components}    </application>`);
  fs.writeFileSync(manifestPath, manifest);
  console.log('AndroidManifest.xml patched');
}
