/** Recursos da interface Android. Ver origem e hashes em docs/apk-assets.json. */
export function Coins({ size = 20 }: { size?: number }) {
  return <img className="aa-apk-icon aa-coin" src={size <= 18 ? '/apk/amino_coin_small.png' : '/apk/amino_coin_big.png'}
    alt="" width={size} height={size} decoding="async" draggable={false}/>;
}

export function Store({ size = 23 }: { size?: number }) {
  return <picture className="aa-apk-icon aa-store-icon">
    <source media="(prefers-reduced-motion: reduce)" srcSet="/apk/ic_sticker_store.png"/>
    <img src="/apk/drawer_store.gif" width={Math.round(size * 130 / 82)} height={size}
      alt="" decoding="async" draggable={false}/>
  </picture>;
}
