import { useEffect, useState } from 'react';

interface PlayerAvatarProps {
  username: string;
  size?: number;
  className?: string;
}

export function PlayerAvatar({ username, size = 32, className = '' }: PlayerAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [username]);

  const initial = (username.trim().charAt(0) || '?').toUpperCase();

  if (failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-[#1A1E28] font-display text-xs font-semibold text-[#7DD3FC] select-none ${className}`}
        aria-label={username}
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={`https://mc-heads.net/avatar/${encodeURIComponent(username)}/64`}
      alt={username}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-md border border-white/[0.08] bg-[#1A1E28] object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

interface PlayerBustProps {
  username: string;
  className?: string;
}

export function PlayerBust({ username, className = '' }: PlayerBustProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [username]);

  if (failed) {
    return (
      <div
        className={`flex h-40 w-28 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#13161D]/80 font-display text-3xl font-bold text-[#7DD3FC]/80 ${className}`}
      >
        {(username.trim().charAt(0) || '?').toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={`https://mc-heads.net/body/${encodeURIComponent(username)}/140`}
      alt={`Skin ${username}`}
      onError={() => setFailed(true)}
      className={`h-[210px] w-auto select-none object-contain drop-shadow-[0_16px_28px_rgba(0,0,0,0.45)] ${className}`}
    />
  );
}
