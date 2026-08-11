import { ChatProvider, useChatContext } from './context/ChatContext.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ChatPage from './pages/ChatPage.jsx';

/**
 * Root component.
 * The app renders the chat room when a username exists (persisted in
 * localStorage across refreshes) and the login screen otherwise.
 */
function AppContent() {
  const { username } = useChatContext();
  return username ? <ChatPage /> : <LoginPage />;
}

export default function App() {
  return (
    <ChatProvider>
      <AppContent />
    </ChatProvider>
  );
}
