// oura/front_end/src/App.tsx
// Root application component. Wraps the canvas in ThemeProvider + DataProvider.
// Exports: App

import { ThemeProvider } from './context/ThemeContext.js';
import { DataProvider } from './context/DataContext.js';
import { Dashboard } from './screens/Dashboard.js';
import styles from './App.module.css';

export function App() {
  return (
    <ThemeProvider>
      <DataProvider>
        <div className={styles.root}>
          <Dashboard />
        </div>
      </DataProvider>
    </ThemeProvider>
  );
}
