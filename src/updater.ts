import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';

export async function verifyAndUpdate() {
  if (import.meta.env.DEV) return;

  try {
    const update = await check();

    if (!update) {
      console.log('Kanso is up to date.');
      return;
    }

    console.log(`Update available: ${update.currentVersion} -> ${update.version}`);

    await update.downloadAndInstall((event) => {
      switch (event.event) {
        case 'Started':
          console.log(`Starting: ${event.data.contentLength ?? 0} bytes`);
          break;
        case 'Progress':
          console.log(`Receive: ${event.data.chunkLength} bytes`);
          break;
        case 'Finished':
          console.log('The update has been finished.');
          break;
      }
    });

    await relaunch();
  } catch (error) {
    console.error('Update check failed:', error);
  }
}