import { describe, expect, it } from 'vitest';
import { roleHome, safeNext } from './nextPath';

describe('safeNext', () => {
  it.each(['/hesaplar', '/hesaplar/1?x=2#y', '/'])('safeNext_SameAppPath_Accepts(%s)', (path) => {
    expect(safeNext(path)).toBe(path);
  });

  it.each([null, '', 'hesaplar', '//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '/giris?next=/', '/\t/evil.example', '/\n/evil.example', '/ /x', '/a\\b'])(
    'safeNext_ForeignOrLoopingPath_Rejects(%s)',
    (path) => {
      expect(safeNext(path)).toBeNull();
    },
  );
});

describe('roleHome', () => {
  it('roleHome_ByRole_ReturnsHome', () => {
    expect(roleHome('Admin')).toBe('/yonetim/islemler');
    expect(roleHome('Customer')).toBe('/');
  });
});
