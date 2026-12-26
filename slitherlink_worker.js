import { generate } from './slitherlink_generator.js';

self.onmessage = ({ data: { size, level, seed, version } }) => {
  try {
    self.postMessage({ puzzle: generate(size, level, seed, version) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
