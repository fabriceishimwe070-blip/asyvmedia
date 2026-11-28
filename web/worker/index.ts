import { runTranscodeJob, runTranscodeOnce } from './engine';

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--job')) {
    const id = Number(args[args.indexOf('--job') + 1]);
    console.log(JSON.stringify(await runTranscodeJob(id), null, 2));
    return;
  }
  if (args.includes('--once')) {
    console.log(JSON.stringify(await runTranscodeOnce(), null, 2));
    return;
  }
  const intervalMs = 15_000;
  console.log('ASYVMEDIA transcode worker started. Press Ctrl+C to stop.');
  for (;;) {
    try {
      await runTranscodeOnce();
    } catch (error) {
      console.error('[worker]', error);
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

void main();
