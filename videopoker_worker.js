import { analyzeHolds } from './videopoker_engine.js';

self.onmessage = ({ data }) => {
  self.postMessage({ id: data.id, analysis: analyzeHolds(data.hand, data.deck) });
};
