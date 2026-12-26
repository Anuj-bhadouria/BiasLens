import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import CaseAudit from './pages/CaseAudit'
import UploadAudit from './pages/UploadAudit'
import TextBias from './pages/TextBias'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/audit/:caseId" element={<CaseAudit />} />
        <Route path="/upload" element={<UploadAudit />} />
        <Route path="/text" element={<TextBias />} />
      </Routes>
    </BrowserRouter>
  )
}
