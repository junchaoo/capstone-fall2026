import Home from './pages/Home';
import Profile from './pages/Profile';
import ChampionAnalysis from './pages/ChampionAnalysis';
import ItemRecommendation from './pages/ItemRecommendation';
import Login from './pages/Login';
import PlayerComparison from './pages/PlayerComparison';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import ProPlayers from './pages/ProPlayers';
import Leaderboard from './pages/Leaderboard';
import Streamers from './pages/Streamers';
import RequireAuth from './components/RequireAuth';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path='/' element={<Home />} />
        <Route path='/profile' element={<Profile />} />
        <Route path='/pro' element={<RequireAuth><ProPlayers /></RequireAuth>} />
        <Route path='/leaderboard' element={<Leaderboard />} />
        <Route path='/streamer' element = {<RequireAuth><Streamers/></RequireAuth>} />
        <Route path='/champions' element={<ChampionAnalysis />} />
        <Route path='/items' element={<ItemRecommendation />} />
        <Route path='/comparison' element={<RequireAuth><PlayerComparison /></RequireAuth>} />
        <Route path='/login' element={<Login />} />
      </Routes>
    </BrowserRouter>
  );
}
