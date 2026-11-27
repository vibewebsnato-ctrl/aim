import React from 'react';
import { Compass, HardDrive, Play, RotateCcw, ShieldAlert } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface TitleOverlayProps {
  dead: boolean;
  deathReason: string;
  needsAuth: boolean;
  isLoggingIn: boolean;
  userEmail: string | null;
  onStart: () => void;
  onRespawn: () => void;
  onOpenDrive: () => void;
  onGoogleSignIn: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  dead,
  deathReason,
  needsAuth,
  isLoggingIn,
  userEmail,
  onStart,
  onRespawn,
  onOpenDrive,
  onGoogleSignIn,
}) => {
  if (dead) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6">
        <div className="w-full max-w-md rounded-xl border border-red-500/35 bg-stone-950 p-7 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-red-500/40 bg-red-950/50">
            <ShieldAlert className="h-6 w-6 text-red-400" />
          </div>
          <h2 className="font-display text-2xl font-bold tracking-wider text-red-400">
            VITAL SIGNS LOST
          </h2>
          <p className="mt-2 text-sm text-stone-300">{deathReason}</p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              onClick={onRespawn}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-bold text-stone-950 transition-colors hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              Respawn at Red Rock Station
            </button>
            <button
              onClick={onOpenDrive}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-stone-900 px-5 py-2.5 text-xs font-semibold text-stone-200 transition-colors hover:bg-stone-800"
            >
              <HardDrive className="h-4 w-4 text-sky-300" />
              Load Save from Google Drive
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between bg-gradient-to-t from-stone-950/90 via-stone-950/35 to-stone-950/60 p-8 md:p-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-display text-sm font-semibold tracking-[0.25em] text-amber-400">
          DESERT HIGHWAY SURVIVAL
        </span>
        <div className="flex items-center gap-3">
          {needsAuth ? (
            <GoogleSignInButton
              onClick={onGoogleSignIn}
              disabled={isLoggingIn}
              label={isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
            />
          ) : (
            <button
              type="button"
              onClick={onOpenDrive}
              className="flex items-center gap-2 rounded-lg border border-sky-400/35 bg-stone-950/85 px-3.5 py-2 text-xs font-semibold text-sky-200 transition-colors hover:bg-stone-900"
            >
              <HardDrive className="h-3.5 w-3.5 text-sky-300" />
              <span>Google Drive Connected{userEmail ? ` · ${userEmail}` : ''}</span>
            </button>
          )}
        </div>
      </div>

      <div className="max-w-2xl">
        <h1 className="font-display text-6xl font-bold tracking-tight text-stone-50 md:text-7xl">
          AIM
        </h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-stone-200">
          You are the sole survivor along an abandoned, scorching desert highway. Scavenge derelict gas stations, motels, and bunkers, restore and upgrade desert vehicles, and survive the alien entities stalking the dunes.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-4">
          <button
            onClick={onStart}
            className="flex items-center gap-2.5 rounded-lg bg-amber-500 px-7 py-3.5 text-sm font-bold text-stone-950 shadow-lg transition-colors hover:bg-amber-400"
          >
            <Play className="h-4 w-4 fill-current" />
            Enter the Desert
          </button>

          <button
            type="button"
            onClick={onOpenDrive}
            className="flex items-center gap-2 rounded-lg border border-white/20 bg-stone-950/85 px-5 py-3.5 text-sm font-semibold text-stone-100 transition-colors hover:bg-stone-900"
          >
            <HardDrive className="h-4 w-4 text-sky-300" />
            Google Drive Saves
          </button>

          <div className="flex items-center gap-2 text-xs text-stone-300">
            <Compass className="h-4 w-4 text-amber-400" />
            <span>WASD Move / Drive · E Interact · V 1P/3P Camera · I Bag · U Garage · O Drive</span>
          </div>
        </div>
      </div>

      <div className="grid max-w-3xl grid-cols-2 gap-4 border-t border-white/15 pt-5 text-xs text-stone-300 sm:grid-cols-4">
        <div>
          <div className="font-semibold text-amber-300">Explorable Buildings</div>
          <div className="mt-0.5 text-stone-400">15+ locations across 7 desert regions</div>
        </div>
        <div>
          <div className="font-semibold text-amber-300">6 Driveable Vehicles</div>
          <div className="mt-0.5 text-stone-400">Custom armor, tires, turbo & paint</div>
        </div>
        <div>
          <div className="font-semibold text-amber-300">Alien Encounters</div>
          <div className="mt-0.5 text-stone-400">Sand Stalkers & Void Sentinels</div>
        </div>
        <div>
          <div className="font-semibold text-amber-300">Day / Night Cycle</div>
          <div className="mt-0.5 text-stone-400">Dynamic sun, dust winds & heat</div>
        </div>
      </div>
    </div>
  );
};
