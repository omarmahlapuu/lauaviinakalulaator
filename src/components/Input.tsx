import { useEffect, useLayoutEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Ban, Check, ChevronDown, CircleHelp, ExternalLink, Minus, Plus, ShoppingBasket } from "lucide-react";
import { chasers } from "../data/chasers";
import { bottleOffer, currentOffer, initialSources, parseSnapshot, validPrice } from "../data/pricing";
import type { PriceSource } from "../data/pricing";
import { formatSize } from "../data/bottleModel";
import { compareShops } from "../data/shopComparison";
import { marketLabel } from "../data/priceSources";
import type { BottleSize, BottleCrowd } from "../types";
const sizes: BottleSize[] = [0.5, 0.7, 1];
const euro = new Intl.NumberFormat("et-EE", { style: "currency", currency: "EUR" });
const currency = (value: number) => euro.format(value);
const cents = (value: number) => Math.round(value * 100);

const Input = ({ size, setSize, onCrowdChange }: { size: BottleSize; setSize: Dispatch<SetStateAction<BottleSize>>; onCrowdChange:Dispatch<SetStateAction<BottleCrowd>> }) => {
    const [budget, setBudget] = useState("30");
    const [sourceName, setSourceName] = useState(initialSources[0].market);
    const [chaserId, setChaserId] = useState("limpa");
    const [sources, setSources] = useState<PriceSource[]>(initialSources);
    const [loadingPrices, setLoadingPrices] = useState(true);
    const [comparison, setComparison] = useState<"bottle" | "litre">("bottle");
    const money = Math.max(0, Math.min(10000, Number(budget) || 0));

    useEffect(() => {
        const controller = new AbortController();
        fetch(`${import.meta.env.BASE_URL}prices.json`, { signal: controller.signal })
            .then(response => { if (!response.ok) throw new Error(); return response.json(); })
            .then(payload => {
                const parsed = parseSnapshot(payload);
                if (parsed.length) {
                    setSources(parsed);
                    setSourceName(current => parsed.some(source => source.market === current) ? current : parsed[0].market);
                }
            }).catch(() => {}).finally(() => { if (!controller.signal.aborted) setLoadingPrices(false); });
        return () => controller.abort();
    }, []);

    const availableSources = sources.filter(item => bottleOffer(item, size));
    const source = availableSources.find(item => item.market === sourceName) ?? availableSources[0] ?? sources[0];
    const chaser = chasers.find(item => item.id === chaserId) ?? chasers[0];
    const vodkaOffer = bottleOffer(source, size);
    const chaserOffer = currentOffer(source.chasers?.[chaser.id]);
    const chaserPrice = chaser.id === "none" ? 0 : chaserOffer?.price;
    const hasPrice = Boolean(vodkaOffer && chaserPrice !== undefined);
    const bottleCents = cents(vodkaOffer?.price ?? 0);
    const unitChasers = chaser.perBottle[size];
    const chaserCents = cents(chaserPrice ?? 0);
    const kitDeposit = cents(vodkaOffer?.deposit ?? 0) + cents(chaserOffer?.deposit ?? 0) * unitChasers;
    const kitCents = bottleCents + chaserCents * unitChasers + kitDeposit;
    const budgetCents = cents(money);
    const count = hasPrice ? Math.floor(budgetCents / kitCents) : 0;
    useLayoutEffect(() => {
        onCrowdChange({ vodka:Math.max(0, count - 1), chasers:count * unitChasers, chaserId:chaser.id });
    }, [count, unitChasers, chaser.id, onCrowdChange]);
    const vodkaSpend = count * bottleCents;
    const chaserSpend = count * unitChasers * chaserCents;
    const depositSpend = count * kitDeposit;
    const totalSpend = vodkaSpend + chaserSpend + depositSpend;
    const publicSavings = count * (cents(vodkaOffer?.regularPrice ?? 0) - bottleCents +
        unitChasers * (cents(chaserOffer?.regularPrice ?? chaserPrice ?? 0) - chaserCents));
    const remaining = budgetCents - totalSpend;
    const segment = (amount: number) => budgetCents > 0 ? amount / budgetCents * 100 : 0;
    const observedAt = source.checkedAt?.[size];
    const scrapedAt = observedAt && Number.isFinite(Date.parse(observedAt)) ? observedAt : null;
    const oldPrices = scrapedAt !== null && Date.now() - Date.parse(scrapedAt) > 7 * 24 * 60 * 60 * 1000;
    const priceStatus = loadingPrices ? "Laadin hindu" : !hasPrice ? "Hind puudub" : !scrapedAt ? "Kuupäev puudub" : oldPrices ? "Vanem hinnavaatlus" : "Poehinnad";
    const sorted = [...availableSources].sort((a, b) => bottleOffer(a, size)!.price - bottleOffer(b, size)!.price);
    const best = sorted[0];
    const shops = compareShops(sources, size, chaser);
    const allPrices = sizes.map(volume => {
        const offer = bottleOffer(source, volume);
        return offer ? offer.price / (comparison === "litre" ? volume : 1) : null;
    });
    const maximum = Math.max(1, ...allPrices.filter(validPrice)) * 1.18;
    const productUrl = source.urls?.[size];
    const chaserStatus = chaser.id === "none" ? "Pealekata" :
        chaserOffer ? `${chaser.volume} · ${chaserOffer.deposit > 0 ? `+${currency(chaserOffer.deposit)} pant` : "pandita"}` : "Poehind puudub";
    const chaserOld = chaserOffer && Date.now() - Date.parse(chaserOffer.checkedAt) > 7 * 24 * 60 * 60 * 1000;

    return (
        <>
            <section className="calculator" id="calculator-panel" aria-labelledby="calculator-title">
                <h1 id="calculator-title" data-enter="rise">Kalkulaator</h1>
                <div className="budget-block" data-enter="rise">
                    <label htmlFor="budget">Sinu eelarve</label>
                    <div className="budget-entry">
                        <input id="budget" type="number" min="0" max="10000" step="0.01" inputMode="decimal" value={budget} onChange={event => setBudget(event.target.value)} onBlur={() => setBudget(String(money))} />
                        <span>€</span>
                        <div className="budget-stepper">
                            <button type="button" className="icon-button" onClick={() => setBudget(String(Math.max(0, money - 5)))} aria-label="Vähenda eelarvet 5 eurot" title="Vähenda 5 €"><Minus size={16} /></button>
                            <button type="button" className="icon-button" onClick={() => setBudget(String(Math.min(10000, money + 5)))} aria-label="Suurenda eelarvet 5 eurot" title="Lisa 5 €"><Plus size={16} /></button>
                        </div>
                    </div>
                    <input className="budget-range" aria-label="Eelarve liugur" type="range" min="0" max={Math.max(150, money)} step="1" value={money} style={{ "--range-fill": `${money / Math.max(150, money) * 100}%` } as React.CSSProperties} onChange={event => setBudget(event.target.value)} />
                    <div className="budget-range-labels"><span>0 €</span><span>{Math.max(150, money)} €</span></div>
                </div>

                <fieldset className="retailer-field" data-enter="rise">
                    <legend className="retailer-heading"><span>Pood</span><span className="price-state"><span />{priceStatus}</span></legend>
                    <div className="retailer-legend"><span><i className="legend-vodka" />Viin</span><span><i className="legend-chaser" />Pealekas</span><span><i className="legend-deposit" />Pant</span><strong title={`${formatSize(size)} + ${unitChasers} × ${chaser.name}, koos pandiga`}>€/komplekt</strong></div>
                    <div className="retailer-options" role="group" aria-label="Vali pood">
                        {shops.rows.map(row => <label key={row.market} className={`retailer-option ${source.market === row.market ? "selected" : ""}`} data-market={row.market}>
                            <input type="radio" name="retailer" value={row.market} checked={source.market === row.market} disabled={row.total === null} onChange={() => setSourceName(row.market)} aria-label={`${marketLabel(row.market)}, ${row.total === null ? "hind puudub" : `${currency(row.total / 100)} komplekt${row.total === shops.cheapest ? ", soodsaim" : ""}`}`} />
                            <span className="retailer-name">{marketLabel(row.market)}</span>
                            <span className="retailer-track" aria-hidden="true"><span className="retailer-bar" style={{ width: `${(row.total ?? 0) / shops.maximum * 100}%` }}>
                                <i className="legend-vodka" style={{ width: `${row.total ? row.vodka / row.total * 100 : 0}%` }} /><i className="legend-chaser" style={{ width: `${row.total ? row.chaser / row.total * 100 : 0}%` }} /><i className="legend-deposit" style={{ width: `${row.total ? row.deposit / row.total * 100 : 0}%` }} />
                            </span></span>
                            <span className="retailer-price"><strong>{row.total === null ? "—" : currency(row.total / 100)}</strong><small>{row.total === null ? loadingPrices ? "Laadin" : "Hind puudub" : row.total === shops.cheapest ? "Soodsaim" : ""}</small></span>
                        </label>)}
                    </div>
                </fieldset>

                <fieldset className="size-field" data-enter="rise">
                    <legend>Lauduri suurus {vodkaOffer?.customerPrice && <span className="customer-offer">Kliendihind {currency(vodkaOffer.customerPrice)}</span>}</legend>
                    <div className="size-options" role="group" aria-label="Lauduri suurus">
                        {sizes.map(volume => {
                            const offer = bottleOffer(source, volume);
                            return <button type="button" key={volume} aria-pressed={size === volume} className={size === volume ? "selected" : ""} onClick={() => setSize(volume)}>
                            {Boolean(offer?.discountPercent) && <b className="offer-badge">−{offer!.discountPercent}%</b>}
                            <span>{formatSize(volume)}</span><small className="price-text">{offer ? currency(offer.price) : "Hind puudub"}{Boolean(offer?.discountPercent) && <del>{currency(offer!.regularPrice)}</del>}</small>
                            {size === volume && <Check size={14} aria-hidden="true" />}
                        </button>; })}
                    </div>
                </fieldset>

                <fieldset className="chaser-field" data-enter="rise">
                    <legend>Pealekas</legend>
                    <div className="chaser-options" role="group" aria-label="Vali pealekas">
                        {chasers.map(item => {
                            const offer = currentOffer(source.chasers?.[item.id]);
                            const price = item.id === "none" ? 0 : offer?.price;
                            return <button type="button" key={item.id} disabled={price === undefined} aria-pressed={chaser.id === item.id} className={chaser.id === item.id ? "selected" : ""} onClick={() => setChaserId(item.id)} title={`${item.name} ${item.volume ?? ""}`}>
                            {Boolean(offer?.discountPercent) && <b className="offer-badge">−{offer!.discountPercent}%</b>}
                            <span className={`chaser-visual chaser-${item.id}`} aria-hidden="true">
                                {item.id === "none" ? <Ban size={22} /> : <img src={`${import.meta.env.BASE_URL}images/${item.id}.webp`} alt="" />}
                            </span>
                            <span>{item.name}</span><small>{price === undefined ? "Puudub" : currency(price)}</small>
                        </button>; })}
                    </div>
                    <div className="select-wrapper compact-chaser">
                        <select aria-label="Vali pealekas" value={chaser.id} onChange={event => setChaserId(event.target.value)}>
                            {chasers.map(item => {
                                const offer = currentOffer(source.chasers?.[item.id]);
                                const price = item.id === "none" ? 0 : offer?.price;
                                return <option key={item.id} value={item.id} disabled={price === undefined}>{item.name} · {price === undefined ? "hind puudub" : currency(price)}{offer?.discountPercent ? ` (−${offer.discountPercent}%)` : ""}</option>;
                            })}
                        </select>
                        <ChevronDown size={16} aria-hidden="true" />
                    </div>
                    <div className="chaser-details">
                        <span>{chaserStatus}</span>
                        <span className="chaser-offer-detail">
                            {Boolean(chaserOffer?.discountPercent) && <><del>{currency(chaserOffer!.regularPrice)}</del><strong>{currency(chaserOffer!.price)}</strong>{chaserOffer?.validUntil && <span>kuni {new Date(chaserOffer.validUntil).toLocaleDateString("et-EE", { day: "2-digit", month: "2-digit", timeZone: "Europe/Tallinn" })}</span>}</>}
                            {chaserOffer?.customerPrice && <span className="customer-offer">Kliendihind {currency(chaserOffer.customerPrice)}</span>}
                            {chaserOld && <span>Vana hind</span>}
                            {chaserOffer && <a href={chaserOffer.url} target="_blank" rel="noreferrer" aria-label={`Vaata ${chaser.name} poes`} title={`Vaata ${chaser.name} poes`}><ExternalLink size={12} /></a>}
                        </span>
                    </div>
                </fieldset>

                <div className={`result-band ${publicSavings > 0 ? "has-saving" : ""}`} data-enter="result" aria-live="polite" aria-atomic="true">
                    <div className="result-count"><ShoppingBasket size={20} aria-hidden="true" /><strong>{hasPrice ? count : "—"}</strong><span>{count === 1 ? "laudur" : "laudurit"}<small>{formatSize(size)} / {hasPrice ? `${currency(kitCents / 100)} komplekt` : "Hind puudub"}</small>{publicSavings > 0 && <small className="result-saving">Säästad {currency(publicSavings / 100)}</small>}</span></div>
                    <div className="result-chaser"><strong>{count * unitChasers}</strong><span>{chaser.id === "none" ? "pealekat" : chaser.name.toLowerCase()}</span></div>
                </div>
                <div className="spend-summary" data-enter="rise"><div><span>Kokku</span><strong>{currency(totalSpend / 100)}</strong></div><div><span>Jääb üle</span><strong>{currency(remaining / 100)}</strong></div></div>
            </section>

            <section className="analytics" id="prices" aria-labelledby="analytics-title">
                <h2 className="analytics-title" id="analytics-title" data-enter="rise">Ülevaade</h2>
                <div className="budget-analysis" data-enter="rise">
                    <div className="section-heading"><h3>Kuhu raha läheb?</h3><CircleHelp size={16} aria-label="Pudelite ja chaserite maksumus sinu eelarves" /></div>
                    <div className="budget-analysis-body">
                        <div className="budget-donut" data-enter="donut" role="img" aria-label={`Kulu ${currency(totalSpend / 100)}, üle ${currency(remaining / 100)}`} style={{ background: `conic-gradient(var(--red) 0% ${segment(vodkaSpend)}%, var(--ink) ${segment(vodkaSpend)}% ${segment(vodkaSpend + chaserSpend)}%, #a0a0a0 ${segment(vodkaSpend + chaserSpend)}% ${segment(totalSpend)}%, var(--line) ${segment(totalSpend)}% 100%)` }}>
                            <div><strong>{Math.round(segment(totalSpend))}%</strong><span>eelarvest</span></div>
                        </div>
                        <dl className="budget-legend">
                            <div><dt><i className="legend-vodka" />Laua Viin</dt><dd>{currency(vodkaSpend / 100)}</dd></div>
                            <div><dt><i className="legend-chaser" />Pealekas</dt><dd>{currency(chaserSpend / 100)}</dd></div>
                            {depositSpend > 0 && <div><dt><i className="legend-deposit" />Pant</dt><dd>{currency(depositSpend / 100)}</dd></div>}
                            <div><dt><i className="legend-left" />Alles</dt><dd>{currency(remaining / 100)}</dd></div>
                        </dl>
                    </div>
                </div>

                <div className="price-analysis" data-enter="rise">
                    <div className="section-heading"><h3>Pudelite hinnavõrdlus</h3><div className="chart-switch" role="group" aria-label="Hinnavõrdluse ühik"><button type="button" aria-pressed={comparison === "bottle"} onClick={() => setComparison("bottle")}>€/pudel</button><button type="button" aria-pressed={comparison === "litre"} onClick={() => setComparison("litre")}>€/liiter</button></div></div>
                    <div className="bottle-chart">
                        {sizes.map((volume, index) => <button type="button" key={volume} disabled={allPrices[index] === null} className={`chart-column ${size === volume ? "selected" : ""}`} onClick={() => setSize(volume)} aria-label={`Vali ${formatSize(volume)}, ${allPrices[index] === null ? "hind puudub" : currency(allPrices[index]!)} ${comparison === "litre" ? "liitri" : "pudeli"} kohta`}>
                            <strong>{allPrices[index] === null ? "—" : currency(allPrices[index]!)}</strong><div className="chart-track"><div className="chart-bar" data-enter="bar" style={{ height: `${(allPrices[index] ?? 0) / maximum * 100}%` }} /></div><span>{formatSize(volume)}</span>
                        </button>)}
                    </div>
                </div>

                <div className="shopping-summary" data-enter="rise">
                    <div className="section-heading"><h3>Sinu ostukorv</h3><span>{marketLabel(source.market)}</span></div>
                    <div className="shopping-row"><span>{count} × Laua Viin {formatSize(size)}</span><strong>{currency(vodkaSpend / 100)}</strong></div>
                    {unitChasers > 0 && <div className="shopping-row"><span>{count * unitChasers} × {chaser.name} {chaser.volume}</span><strong>{currency(chaserSpend / 100)}</strong></div>}
                    {depositSpend > 0 && <div className="shopping-row"><span>Pant</span><strong>{currency(depositSpend / 100)}</strong></div>}
                    <div className="shopping-total"><span>Kokku</span><strong>{currency(totalSpend / 100)}</strong></div>
                    {publicSavings > 0 && <div className="shopping-saving"><span>Säästad</span><strong>{currency(publicSavings / 100)}</strong></div>}
                    {productUrl && <a className="shop-link" href={productUrl} target="_blank" rel="noreferrer">Vaata toodet poes<ExternalLink size={15} /></a>}
                    <p className="price-note">
                        <span className="full-price-note">{availableSources.length > 1 && best && `Madalaim pudelihind: ${marketLabel(best.market)}. `}{scrapedAt && `Vaadeldud ${new Date(scrapedAt).toLocaleDateString("et-EE")}. `}{oldPrices ? "Vanem hinnavaatlus. " : ""}Pant sisaldub kogusummas. Lõplik hind poes.</span>
                        <span className="compact-price-note">{scrapedAt ? new Date(scrapedAt).toLocaleDateString("et-EE") : "Hind puudub"} · {oldPrices ? "Vana hind. " : ""}Koos pandiga.</span>
                    </p>
                </div>
            </section>
        </>
    );
};
export default Input;
