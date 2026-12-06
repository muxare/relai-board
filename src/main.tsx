import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { createPinnedRepos } from './storage/pinnedRepos';
import { PinnedReposProvider } from './storage/usePinnedRepos';

const pinnedRepos = createPinnedRepos(localStorage);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PinnedReposProvider store={pinnedRepos}>
      <App />
    </PinnedReposProvider>
  </StrictMode>,
);
