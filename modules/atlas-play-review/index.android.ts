import {requireOptionalNativeModule} from 'expo';

type PlayReview = {requestReview:()=>Promise<void>};

export async function requestReview() {
  try {
    await requireOptionalNativeModule<PlayReview>('AtlasPlayReview')?.requestReview();
  } catch { /* Finishing a trip never depends on Play. */ }
}
