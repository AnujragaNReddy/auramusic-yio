import { useProfile } from '../store/ProfileContext.jsx';
import { useAuth } from '../store/AuthContext.jsx';
import { AvatarArt } from './Illustrations.jsx';

/**
 * The listener's avatar, the same everywhere: their Google photo when signed
 * in (unless they picked a character in Settings), otherwise the drawn
 * character in the current theme's colours.
 */
export default function UserAvatar({ className }) {
  const { theme, avatar } = useProfile();
  const { user } = useAuth();
  const usePhoto = Boolean(user?.photo) && (avatar === 'auto' || avatar === 'photo');
  if (usePhoto) return <img className={className} src={user.photo} alt="" referrerPolicy="no-referrer" />;
  return <AvatarArt theme={theme} className={className} />;
}
