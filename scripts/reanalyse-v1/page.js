// Runs in the browser (bundled by run.mjs). It uses the app's own code in the
// state of a browser that has never used the app: the default parent set
// (Human 32 v1), the default Analysis Settings (repeatable runs on), no
// corrections, and the app's analyzeImage, the call the Analyze and Reanalyze
// buttons make. Each image is fetched as bytes and handed over as a File, as
// the Reanalyze button does with a stored image.
import { analyzeImage } from '@/composables/useImageAnalysis';
import { useParentColors } from '@/composables/useParentColors';
import { useAnalysisSettings } from '@/composables/useAnalysisSettings';

const post = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const run = async () => {
  if (localStorage.length) throw new Error('This browser profile has stored settings; run.mjs starts a fresh one');
  const { activeParentSet } = useParentColors();
  const { settings } = useAnalysisSettings();
  const source = await (await fetch('/source.json')).json();
  await post('/start', { parentSet: { id: activeParentSet.value.id, version: activeParentSet.value.version }, settings: settings.value, userAgent: navigator.userAgent });

  for (const preset of source.presets) {
    for (const image of preset.images) {
      const blob = await (await fetch(`/img/${image.id}`)).blob();
      const file = new File([blob], image.title, { type: blob.type });
      try {
        const { colors, analysisSettings, metadata } = await analyzeImage(file, activeParentSet.value, settings.value, []);
        await post('/result', { id: image.id, colors, analysisSettings, metadata });
      } catch (error) {
        await post('/result', { id: image.id, error: String(error?.message || error) });
      }
    }
  }
  await post('/done', {});
};

run().catch((error) => post('/fail', { error: String(error?.stack || error) }));
