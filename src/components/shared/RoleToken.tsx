import React from 'react';
import { Alignment, RoleDefinition } from '../../types/scenario';
import { ReminderTokenInstance } from '../../types/game';
import { getRoleIcon } from '../../scenarios/registry';

interface RoleTokenProps {
  role?: RoleDefinition;
  rolesMap?: Record<string, RoleDefinition>;
  alignment?: Alignment | null;
  alive?: boolean;
  ghostVoteAvailable?: boolean;
  isTraveller?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showRoleName?: boolean;
  disguiseRole?: RoleDefinition;
  reminders?: ReminderTokenInstance[];
  unreadCount?: number;
  connected?: boolean;
  playerName?: string;
  seatNumber?: number;
  selected?: boolean;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<NonNullable<RoleTokenProps['size']>, string> = {
  xs: 'w-9 h-9',
  sm: 'w-12 h-12',
  md: 'w-16 h-16',
  lg: 'w-24 h-24',
  xl: 'w-32 h-32',
};

const REMINDER_STYLE: Record<NonNullable<ReminderTokenInstance['kind']>, string> = {
  poisoned: 'bg-emerald-950/95 text-emerald-300 border-emerald-500/70',
  drunk: 'bg-amber-950/95 text-amber-300 border-amber-500/70',
  protected: 'bg-sky-950/95 text-sky-200 border-sky-400/70',
  dead: 'bg-red-950/95 text-red-200 border-red-500/70',
  no_ability: 'bg-zinc-900/95 text-zinc-300 border-zinc-500/70',
  info: 'bg-purple-950/95 text-purple-200 border-purple-400/60',
  custom: 'bg-amber-900/90 text-amber-100 border-amber-400/60',
};

export const RoleToken: React.FC<RoleTokenProps> = ({
  role,
  rolesMap,
  alignment,
  alive = true,
  ghostVoteAvailable = true,
  isTraveller = false,
  size = 'md',
  showRoleName = true,
  disguiseRole,
  reminders,
  unreadCount = 0,
  connected,
  playerName,
  seatNumber,
  selected = false,
  onClick,
}) => {
  const ringColor = isTraveller
    ? 'ring-2 ring-amber-400/90'
    : alignment === 'evil'
    ? 'ring-2 ring-red-600/90'
    : alignment === 'good'
    ? 'ring-2 ring-blue-500/90'
    : 'ring-1 ring-amber-500/50';

  const selectedRing = selected ? 'ring-4 ring-amber-300 scale-105' : '';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex flex-col items-center select-none focus:outline-none transition-transform active:scale-95 ${
        onClick ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      {/* Jeton rond principal */}
      <div
        className={`relative rounded-full flex items-center justify-center transition-all ${
          SIZE_CLASSES[size]
        } ${alive ? 'token-parchment' : 'token-parchment-dead'} ${ringColor} ${selectedRing}`}
      >
        {role ? (
          <img
            src={getRoleIcon(role, alignment)}
            alt={role.name}
            className={`w-[82%] h-[82%] object-contain pointer-events-none transition-opacity ${
              alive ? 'opacity-100' : 'opacity-45 grayscale-[35%]'
            }`}
            loading="lazy"
          />
        ) : (
          <span className="font-serif-gothic text-stone-700 font-bold text-lg">?</span>
        )}

        {/* Linceul noir (Shroud) quand le joueur est mort (fidèle à la boîte p. 10) */}
        {!alive && (
          <div
            title="Mort (Linceul)"
            className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-5 h-7 bg-zinc-950 border border-zinc-500/80 shadow-md flex flex-col items-center justify-start pt-0.5 z-10"
            style={{
              clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
            }}
          >
            <span className="text-[9px] leading-none text-zinc-200">💀</span>
          </div>
        )}

        {/* Jeton de vote fantôme pour les joueurs morts */}
        {!alive && (
          <div
            title={
              ghostVoteAvailable
                ? '1 jeton de vote fantôme disponible'
                : 'Jeton de vote fantôme épuisé'
            }
            className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border flex items-center justify-center text-[9px] font-bold shadow z-10 ${
              ghostVoteAvailable
                ? 'bg-violet-600 border-violet-200 text-white'
                : 'bg-zinc-900 border-zinc-600 text-zinc-500 line-through'
            }`}
          >
            V
          </div>
        )}

        {/* Numéro de siège */}
        {typeof seatNumber === 'number' && (
          <span className="absolute -top-1 -left-1 w-4.5 h-4.5 rounded-full bg-[#160f24] border border-amber-500/60 text-[10px] font-bold text-amber-200 flex items-center justify-center shadow">
            {seatNumber}
          </span>
        )}

        {/* Point de connexion réseau */}
        {typeof connected === 'boolean' && (
          <span
            title={connected ? 'Connecté' : 'Déconnecté'}
            className={`absolute top-0 right-0 w-2.5 h-2.5 rounded-full border border-black ${
              connected ? 'bg-emerald-400' : 'bg-zinc-500'
            }`}
          />
        )}

        {/* Badge de message non lu */}
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-amber-500 text-black font-extrabold text-[10px] flex items-center justify-center shadow-lg animate-pulse z-20">
            {unreadCount}
          </span>
        )}

        {/* Mini-icône du faux rôle cru par l'Ivrogne */}
        {disguiseRole && (
          <div
            title={`Croit être : ${disguiseRole.name}`}
            className="absolute -bottom-1.5 -left-1.5 w-6 h-6 rounded-full token-parchment border-2 border-amber-500 shadow flex items-center justify-center z-10"
          >
            <img
              src={getRoleIcon(disguiseRole)}
              alt={disguiseRole.name}
              className="w-5 h-5 object-contain"
            />
          </div>
        )}
      </div>

      {/* Nom du joueur + Nom du rôle */}
      {(playerName || (showRoleName && role)) && (
        <div className="mt-1 flex flex-col items-center max-w-[92px] text-center leading-tight">
          {playerName && (
            <span
              className={`text-[11px] font-semibold truncate max-w-full px-1.5 py-0.5 rounded ${
                alive
                  ? 'bg-black/70 text-stone-100'
                  : 'bg-zinc-900/85 text-zinc-400 line-through decoration-red-500/80'
              }`}
            >
              {playerName}
            </span>
          )}
          {showRoleName && role && (
            <span
              className={`text-[10px] font-medium truncate max-w-full mt-0.5 ${
                alignment === 'evil'
                  ? 'text-red-300'
                  : isTraveller
                  ? 'text-amber-300'
                  : 'text-sky-300'
              }`}
            >
              {role.name}
              {disguiseRole ? ` (${disguiseRole.name})` : ''}
            </span>
          )}
        </div>
      )}

      {/* Jetons de rappel actifs avec logo du rôle source (Lavandière, Archiviste, Détective, Voyante...) */}
      {reminders && reminders.length > 0 && (
        <div className="mt-0.5 flex flex-wrap justify-center gap-0.5 max-w-[114px]">
          {reminders.slice(0, 4).map((rem) => {
            const srcRole = rolesMap?.[rem.sourceRoleId];
            return (
              <span
                key={rem.id}
                title={srcRole ? `${srcRole.name} : ${rem.label}` : rem.label}
                className={`text-[9px] leading-tight px-1 py-0.5 rounded border font-semibold max-w-[108px] shadow-sm inline-flex items-center gap-1 ${
                  REMINDER_STYLE[rem.kind ?? 'info']
                }`}
              >
                {srcRole ? (
                  <span className="w-3.5 h-3.5 rounded-full token-parchment inline-flex items-center justify-center shrink-0">
                    <img
                      src={getRoleIcon(srcRole)}
                      alt={srcRole.name}
                      className="w-3 h-3 object-contain"
                    />
                  </span>
                ) : (
                  <>
                    {rem.kind === 'poisoned' && '☠ '}
                    {rem.kind === 'protected' && '🛡 '}
                    {rem.kind === 'drunk' && '🍺 '}
                  </>
                )}
                <span className="truncate">{rem.label}</span>
              </span>
            );
          })}
          {reminders.length > 4 && (
            <span className="text-[9px] px-1 rounded bg-zinc-800 text-zinc-300 border border-zinc-600">
              +{reminders.length - 4}
            </span>
          )}
        </div>
      )}
    </button>
  );
};
