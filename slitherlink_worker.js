import { generate } from './slitherlink_generator.js';

self.onmessage = ({ data: { size, level, seed } }) => {
  try {
    self.postMessage({ puzzle: generate(size, level, seed) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
