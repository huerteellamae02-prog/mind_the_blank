import fs from 'fs';

const src = 'public/assets/audio/ivanttraveso-music-for-puzzle-game-146738.mp3';
const dest = 'public/ivanttraveso-music-for-puzzle-game-146738.mp3';

try {
  if (fs.existsSync(src)) {
    const srcSize = fs.statSync(src).size;
    fs.copyFileSync(src, dest);
    const destSize = fs.statSync(dest).size;
    console.log(`Successfully copied soundtrack to public root. Source size: ${srcSize} bytes, Destination size: ${destSize} bytes.`);
  } else {
    console.warn('Source soundtrack not found under assets/audio. Checking destination...');
    if (fs.existsSync(dest)) {
      const destSize = fs.statSync(dest).size;
      console.log(`Soundtrack already exists at destination public root. Size: ${destSize} bytes.`);
    } else {
      console.error('Soundtrack not found at source or destination!');
    }
  }

  // Also check public/assets/audio/background-music.mp3
  const bgmMusic = 'public/assets/audio/background-music.mp3';
  if (fs.existsSync(bgmMusic)) {
    console.log(`Found background-music.mp3 under assets/audio. Size: ${fs.statSync(bgmMusic).size} bytes.`);
  }
} catch (e) {
  console.error('Soundtrack checks failed:', e.message);
}
