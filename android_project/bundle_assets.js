const fs = require('fs');
const path = require('path');

const baseDir = path.resolve(__dirname, '..');
const outDir = path.resolve(__dirname, 'build', 'assets');

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

let html = fs.readFileSync(path.join(baseDir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(baseDir, 'style.css'), 'utf8');
const audio = fs.readFileSync(path.join(baseDir, 'audio.js'), 'utf8');
const soundData = fs.readFileSync(path.join(baseDir, 'sound_data.js'), 'utf8');
const scheduler = fs.readFileSync(path.join(baseDir, 'scheduler.js'), 'utf8');
const app = fs.readFileSync(path.join(baseDir, 'app.js'), 'utf8');

// 1. Safely inline CSS
const styleBlock = '<style>\n' + css + '\n</style>';
const linkTagRegex = /<link\s+rel=["']stylesheet["']\s+href=["']style\.css["']\s*\/?>/i;
html = html.replace(linkTagRegex, () => styleBlock);

// 2. Remove all external script tags
html = html.replace(/<script\s+src="[^"]+"><\/script>/gi, '');

// 3. Safely inline all JavaScript into unified block
const combinedJs = soundData + '\n;\n' + audio + '\n;\n' + scheduler + '\n;\n' + app;
const scriptBlock = '\n<script>\n' + combinedJs + '\n</script>\n';
html = html.replace('</body>', () => scriptBlock + '</body>');

const targetPath = path.join(outDir, 'index.html');
fs.writeFileSync(targetPath, html, 'utf8');

// Copy audio files and logo if present
const logoSrc = path.join(baseDir, 'logo.png');
if (fs.existsSync(logoSrc)) {
  fs.copyFileSync(logoSrc, path.join(outDir, 'logo.png'));
}

const soundFiles = ['bell_chime.wav', 'healing_bell.mp3', 'temple_bell.mp3', 'om_bell.mp3'];
soundFiles.forEach(f => {
  const p = path.join(baseDir, 'sounds', f);
  if (fs.existsSync(p)) {
    fs.copyFileSync(p, path.join(outDir, f));
  }
});

console.log('Successfully bundled self-contained index.html into', targetPath);

// 4. Verify syntax of each inlined script
const scriptRegex = /<script>([\s\S]*?)<\/script>/gi;
let match;
let scriptIdx = 0;
let hasError = false;

while ((match = scriptRegex.exec(html)) !== null) {
  scriptIdx++;
  try {
    new Function(match[1]);
    console.log(`Script ${scriptIdx} syntax: VALID ✅`);
  } catch (err) {
    hasError = true;
    console.error(`Script ${scriptIdx} syntax ERROR ❌:`, err.message);
  }
}

if (hasError) {
  console.error('CRITICAL: Script bundling failed with syntax errors!');
  process.exit(1);
} else {
  console.log('ALL SCRIPTS COMPILED & VALIDATED CLEANLY! 🎉');
}
