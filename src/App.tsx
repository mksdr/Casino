import type React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CasinoProvider } from './context/CasinoContext';
import { DisplayPage } from './pages/DisplayPage';
import { HostPage } from './pages/HostPage';
import { PlayerPage } from './pages/PlayerPage';

export const App: React.FC = () => {
  return (
    <CasinoProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<PlayerPage />} />
          <Route path="/display" element={<DisplayPage />} />
          <Route path="/host" element={<HostPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </CasinoProvider>
  );
};

export default App;
