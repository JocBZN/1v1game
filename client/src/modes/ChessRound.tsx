import { useEffect, useMemo, useRef, useState } from 'react';
import { play } from '../lib/sound';
import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { Check } from 'lucide-react';
import { WaitingNote } from './ItemHeader';
import type { ModeProps } from './types';
import { useHint } from '../state/duel';
import { alpha, C } from '../lib/theme';

interface PuzzleItem {
  fen: string;
  color: 'w' | 'b';
  theme: string;
  index: number;
  total: number;
}

type Status = 'thinking' | 'pending' | 'opponent' | 'solved' | 'failed';

/** Wooden piece sounds: a knock for a move, a sharper one for a capture, a small ping for check. */
function moveSound(captured: unknown, check: boolean) {
  play(captured ? 'chessCapture' : 'chessMove');
  if (check) play('chessCheck');
}

export function ChessRound({ item, feedback, onAnswer, waiting }: ModeProps<PuzzleItem>) {
  const chessRef = useRef(new Chess(item?.data.fen));
  // react-chessboard v5 needs a real FEN (it has no 'start' keyword).
  const [fen, setFen] = useState<string>(() => item?.data.fen ?? chessRef.current.fen());
  const [status, setStatus] = useState<Status>('thinking');
  const [selected, setSelected] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const paidHint = useHint(item);
  const [hint, setHint] = useState<[string, string] | null>(null);
  const [solvedCount, setSolvedCount] = useState(0);
  const [toast, setToast] = useState<{ text: string; good: boolean; seq: number } | null>(null);

  // New puzzle from the server.
  useEffect(() => {
    if (!item) return;
    chessRef.current = new Chess(item.data.fen);
    setFen(item.data.fen);
    setStatus('thinking');
    setSelected(null);
    setLastMove(null);
    setHint(null);
  }, [item?.round, item?.item]);

  // Server verdict for the move we just sent.
  useEffect(() => {
    if (!feedback || !item || feedback.item !== item.item || feedback.round !== item.round) return;
    if (feedback.solved) {
      play('correct');
      setStatus('solved');
      setSolvedCount((c) => c + 1);
      setToast({ text: `Solved! +${feedback.points}`, good: true, seq: feedback.seq });
    } else if (feedback.failed) {
      play('wrong');
      setStatus('failed');
      const sol = feedback.solution as string | undefined;
      if (sol) setHint([sol.slice(0, 2), sol.slice(2, 4)]);
      setToast({ text: 'Wrong move', good: false, seq: feedback.seq });
    } else if (feedback.reply) {
      const reply = feedback.reply as string;
      setStatus('opponent');
      const t = setTimeout(() => {
        try {
          const m = chessRef.current.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
          moveSound(m.captured, chessRef.current.inCheck());
          setFen(chessRef.current.fen());
          setLastMove([reply.slice(0, 2), reply.slice(2, 4)]);
        } catch {
          /* ignore */
        }
        setStatus('thinking');
      }, 450);
      return () => clearTimeout(t);
    }
  }, [feedback?.seq]);

  const myColor = item?.data.color ?? 'w';

  function tryMove(from: string, to: string): boolean {
    if (status !== 'thinking' || !item) return false;
    const chess = chessRef.current;
    const piece = chess.get(from as Square);
    if (!piece || piece.color !== myColor) return false;
    const promotion = piece.type === 'p' && (to[1] === '8' || to[1] === '1') ? 'q' : undefined;
    try {
      const m = chess.move({ from, to, promotion });
      moveSound(m.captured, chess.inCheck());
    } catch {
      return false; // illegal: just snap back, no penalty
    }
    setFen(chess.fen());
    setLastMove([from, to]);
    setSelected(null);
    setStatus('pending');
    onAnswer(from + to + (promotion ?? ''));
    return true;
  }

  const legalTargets = useMemo(() => {
    if (!selected) return [];
    try {
      return chessRef.current.moves({ square: selected as Square, verbose: true }).map((m) => m.to);
    } catch {
      return [];
    }
  }, [selected, fen]);

  const squareStyles: Record<string, React.CSSProperties> = {};
  if (paidHint?.from) squareStyles[paidHint.from as string] = { boxShadow: 'inset 0 0 0 4px #f6b73c', background: 'rgba(246,183,60,0.35)' };
  if (lastMove) for (const s of lastMove) squareStyles[s] = { background: alpha(C.orange, 45) };
  if (selected) squareStyles[selected] = { background: alpha(C.cyan, 55) };
  for (const s of legalTargets) {
    squareStyles[s] = { ...(squareStyles[s] ?? {}), backgroundImage: 'radial-gradient(circle, rgba(70,66,94,0.3) 20%, transparent 22%)' };
  }

  if (waiting) return <WaitingNote />;
  if (!item) return <div className="m-auto text-muted">…</div>;

  const frame = status === 'solved' ? `0 0 0 3px ${C.cyan}` : status === 'failed' ? `0 0 0 3px ${C.red}` : `0 0 0 1px ${C.line}`;

  return (
    <div className="flex flex-1 flex-col items-center">
      <div className="mb-2 flex w-full items-center justify-between text-xs">
        <span className="label">Puzzle {item.data.index + 1}</span>
        <span className="chip bg-cyan-soft text-cyan-strong">{item.data.theme}</span>
        <span className="flex items-center gap-1 font-bold text-cyan-strong"><Check size={15} strokeWidth={3} /> {solvedCount}</span>
      </div>

      <div className="relative w-full max-w-[min(100%,420px)]" data-no-tap-sound>
        <div className={`overflow-hidden rounded-xl transition-shadow ${status === 'failed' ? 'animate-shake' : ''}`} style={{ boxShadow: frame }}>
          <Chessboard
            options={{
              id: `pz-${item.round}-${item.item}`,
              position: fen,
              boardOrientation: myColor === 'w' ? 'white' : 'black',
              allowDragging: status === 'thinking',
              animationDurationInMs: 180,
              darkSquareStyle: { backgroundColor: C.boardDark },
              lightSquareStyle: { backgroundColor: C.boardLight },
              squareStyles,
              arrows: hint ? [{ startSquare: hint[0], endSquare: hint[1], color: 'rgba(0, 127, 143, 0.9)' }] : [],
              canDragPiece: ({ piece }) => status === 'thinking' && piece.pieceType[0] === myColor,
              onPieceDrop: ({ sourceSquare, targetSquare }) => (targetSquare ? tryMove(sourceSquare, targetSquare) : false),
              onSquareClick: ({ square, piece }) => {
                if (status !== 'thinking') return;
                if (selected && legalTargets.includes(square as Square)) {
                  tryMove(selected, square);
                  return;
                }
                setSelected(piece && piece.pieceType[0] === myColor ? square : null);
              },
            }}
          />
        </div>
        {toast && (
          <div key={toast.seq} className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center float-up"
          >
            <span className={`rounded-full px-4 py-2 text-lg font-semibold ${toast.good ? 'bg-cyan text-text' : 'bg-red text-cream'}`}>
              {toast.text}
            </span>
          </div>
        )}
      </div>

      <div className="mt-3 text-center text-sm text-muted">
        {status === 'thinking' && (
          <>
            {myColor === 'w' ? 'White to move' : 'Black to move'} <span className="inline-block h-3 w-3 rounded-full align-middle" style={{ background: myColor === 'w' ? '#fff' : '#46425e', boxShadow: '0 0 0 1px #dcc59a' }} />
          </>
        )}
        {status === 'pending' && 'Checking…'}
        {status === 'opponent' && 'Correct! Opponent replies…'}
        {status === 'solved' && <span className="font-medium text-cyan-strong">Correct. Next puzzle coming up.</span>}
        {status === 'failed' && <span className="font-medium text-red">Puzzle lost. The arrow shows the right move.</span>}
      </div>
    </div>
  );
}
