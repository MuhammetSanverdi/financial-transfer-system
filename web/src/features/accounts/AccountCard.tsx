import type { ReactNode, Ref } from 'react';
import { Link } from 'react-router';
import type { Account } from '../../api/queries';
import { accountStatusLabels, currencyNames } from '../../lib/labels';
import { IconPlus } from '../../ui/icons';
import { Money } from '../../ui/Money';
import { Bone } from '../../ui/Skeleton';
import { AccountNumber } from './AccountNumber';
import styles from './AccountCard.module.css';

type Props = {
  account: Account;
  // hero: the account page's header (name is the page's h1, full number); tile: a link in a list of cards.
  variant?: 'tile' | 'hero';
};

/** An account as a card: name, number with copy, currency or status, and the balance. */
export function AccountCard({ account: a, variant = 'tile' }: Props) {
  const hero = variant === 'hero';
  const name = hero ? (
    <h1 className={styles.name}>{a.name}</h1>
  ) : (
    // Stretched over the card by CSS; the copy button stays above it.
    <Link to={`/hesaplar/${a.id}`} className={`${styles.name} ${styles.link}`}>
      {a.name}
    </Link>
  );
  const tag = hero || a.status !== 'Active' ? accountStatusLabels[a.status] : a.currency;
  const cls = [styles.card, hero ? styles.hero : a.status !== 'Active' ? styles.passive : ''].filter(Boolean).join(' ');

  return (
    <div className={cls}>
      <div className={styles.top}>
        <div className={styles.ident}>
          {name}
          <div className={styles.number}>
            <AccountNumber accountNumber={a.accountNumber} accountName={a.name} full={hero} />
          </div>
        </div>
        <span className={styles.tag} data-status={hero ? a.status : undefined}>
          {tag}
        </span>
      </div>
      <div>
        <div className={styles.balanceLabel}>Kullanılabilir bakiye{hero ? ` · ${currencyNames[a.currency]}` : ''}</div>
        <Money amount={a.balance} currency={a.currency} inline className={styles.balance} />
      </div>
    </div>
  );
}

/** The card's frame with grey lines where its text goes; a hero keeps an h1 for focus and screen readers. */
export function AccountCardSkeleton({ variant = 'tile' }: { variant?: 'tile' | 'hero' }) {
  const hero = variant === 'hero';
  return (
    <div className={hero ? `${styles.card} ${styles.hero}` : styles.card} aria-hidden={hero ? undefined : true}>
      <div className={styles.top}>
        <div className={styles.ident}>
          {hero ? <h1 className="sr-only">Hesap detayı</h1> : null}
          <Bone width={hero ? 150 : 110} height={hero ? 18 : 15} className={styles.boneName} />
          <Bone width={hero ? 190 : 90} height={13} className={styles.boneNumber} />
        </div>
        <Bone width={hero ? 64 : 40} height={22} radius={hero ? 999 : 6} />
      </div>
      <div>
        <Bone width={hero ? 150 : 110} height={12} className={styles.boneLabel} />
        <Bone width={hero ? 180 : 130} height={hero ? 34 : 24} className={styles.boneBalance} />
      </div>
    </div>
  );
}

/** Dashed card that opens a new account. */
export function AddAccountCard({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" className={[styles.card, styles.add, className].filter(Boolean).join(' ')} onClick={onClick}>
      <IconPlus />
      Yeni hesap aç
    </button>
  );
}

type CardsProps = {
  label: string;
  children: ReactNode[];
  ref?: Ref<HTMLUListElement>;
  onScroll?: () => void;
};

/** Cards in one snapping row that scrolls sideways at every width. Each child is wrapped in a list item. */
export function AccountCards({ label, children, ref, onScroll }: CardsProps) {
  return (
    <ul ref={ref} className={styles.cards} aria-label={label} onScroll={onScroll}>
      {children.map((child, i) => (
        <li key={i} className={styles.cardItem}>
          {child}
        </li>
      ))}
    </ul>
  );
}
