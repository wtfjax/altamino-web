import React from 'react';
import { createRoot } from 'react-dom/client';
import Forum from './Forum';
import './styles.css';
import './native.css';
import './forum/forum.css';
import './forum/feed.css';
import './forum/overlays.css';
import './forum/chat.css';
import './forum/community.css';
import './forum/members.css';
import './forum/profile.css';
import './forum/room.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><Forum /></React.StrictMode>);
