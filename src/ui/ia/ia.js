/* IA · appel à Claude via la clé de l'utilisateur (gardée par Android), marque IA, erreurs.
   Dépend de : BR.aiAsk (Java : MainActivity ajoute la clé, jamais renvoyée au WebView).
   Règle : l'IA est discrète et désactivable ; elle choisit, l'app calcule. */
/* ---------- IA (Claude, via la clé API de l'utilisateur) ----------
   La clé ne transite jamais par cette page : elle est chiffrée côté Android (Keystore) et ajoutée à la requête par le code Java.
   Ici : la marque IA (originale, propre à Solde), l'animation de chargement, l'appel au modèle. */
const AI_MODEL = 'claude-haiku-5-5', AI_NAME = 'Claude Haiku';
let aiHintC = null;
function aiHint() { if (aiHintC == null) { try { aiHintC = BR && BR.aiKeyHint ? String(BR.aiKeyHint() || '') : ''; } catch (e) { aiHintC = ''; } } return aiHintC; }
const aiAvail = () => !!(BR && BR.aiAsk);
const aiReady = () => aiAvail() && S.settings.ai !== false && netOk('claude') && !!aiHint();
/* Marque IA de Solde : une étincelle à quatre branches, dans les couleurs de l'app */
function aiMark(sz, col) { return `<svg class="ai-mark" width="${sz || 16}" height="${sz || 16}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${col || 'currentColor'}" d="M12 2.5c.7 4.9 2.6 6.8 7.5 7.5-4.9.7-6.8 2.6-7.5 7.5-.7-4.9-2.6-6.8-7.5-7.5 4.9-.7 6.8-2.6 7.5-7.5z"/><path fill="${col || 'currentColor'}" d="M19 15.5c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3z" opacity=".55"/></svg>`; }
/* Chargement : l'étincelle pivote d'un quart de tour en respirant, le texte se lit en balayage. Se pose n'importe où. */
/* Logo Claude : récupéré sur le site claude.ai par le téléphone, comme les logos des banques (rien d'intégré à l'app) ; étincelle de Solde en attendant */
/* sans l'option Logos des banques, il n'est jamais demandé : seule une icône déjà gardée se montre */
const claudeLogo = () => { try { return !(S && S.settings.logos) ? (LOGOS['claude.ai'] || {}).d || null : logoOf({ domain: 'claude.ai' }); } catch (e) { return null; } };
function aiIco(sz, onBlue) { const d = claudeLogo(); return d ? `<img src="${d}" alt="Claude" style="flex:none;width:${sz}px;height:${sz}px;border-radius:${Math.round(sz * .24)}px;object-fit:contain;background:#fff${onBlue ? '' : ';box-shadow:0 0 0 1px #E3E4E8'}">` : aiMark(sz, onBlue ? '#fff' : null); }
const aiLoading = txt => `<span class="ai-load" role="status">${aiMark(18)}<span class="ai-shim">${esc(txt || AI_NAME + ' réfléchit…')}</span></span>`;
const aiTag = (txt) => `<span class="ai-tag">${aiIco(16)}${esc(txt || AI_NAME)}</span>`;
function aiAsk(system, user, max, model) {
  if (!aiAvail()) return Promise.reject(new Error('Disponible dans l\'app Android.')); if (!netOk('claude')) return netNo();
  const body = JSON.stringify({ model: model || AI_MODEL, max_tokens: max || 400, system, messages: [{ role: 'user', content: user }] });
  return new Promise((ok, ko) => { const id = ++reqId; waiting[id] = { ok, ko }; BR.aiAsk(body, id); setTimeout(() => { if (waiting[id]) { delete waiting[id]; ko(new Error('délai dépassé')); } }, 90000); })
    .then(t => { const j = JSON.parse(t); return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join(''); });
}
/* Réponse structurée garantie : le modèle doit remplir un outil dont le schéma est imposé (pas de JSON à extraire d'un texte) */
/* Appel brut : renvoie la réponse JSON de l'API, ou une erreur avec code et corps */
let aiUse = null; /* jetons du dernier appel : { in, out } */
function aiRaw(obj) {
  if (!netOk('claude')) return netNo();
  return new Promise((ok, ko) => { const id = ++reqId; waiting[id] = { ok, ko }; BR.aiAsk(JSON.stringify(obj), id); setTimeout(() => { if (waiting[id]) { delete waiting[id]; ko(new Error('délai dépassé')); } }, 180000); }).then(t => { ui.aiRaw = t.slice(0, 3000); const j = JSON.parse(t), u = j.usage; aiUse = u ? { in: u.input_tokens || 0, out: u.output_tokens || 0 } : null; return j; });
}
/* Les modèles récents réfléchissent avant de répondre : cette réflexion consomme le budget de jetons et interdit l'outil imposé.
   On la coupe (thinking désactivé) quand le modèle l'accepte, on laisse une grande marge de jetons, et on propose l'outil (« auto ») ;
   à défaut d'appel d'outil, on lit le JSON du texte. Les tableaux renvoyés sous forme de texte sont relus. */
async function aiTool(system, user, name, schema, max, model, extra) {
  if (!aiAvail()) throw new Error('Disponible dans l\'app Android.');
  const base = { model: model || AI_MODEL, max_tokens: Math.max(max || 0, 8000), system: system + '\n\nRépondez uniquement en appelant l\'outil « ' + name + ' », une seule fois, avec la réponse complète, sans aucun texte autour.', tools: [{ name, description: 'Enregistre la réponse dans l\'app Solde. À appeler une seule fois avec la réponse complète.', input_schema: schema }], tool_choice: { type: 'auto' }, messages: [{ role: 'user', content: user }] };
  let j;
  if (extra) { Object.assign(base, extra); if (S.settings.aiNoTemp) delete base.temperature; }
  const send = async b => { try { return await aiRaw(b); } catch (e) { if (e.code === 400 && b.temperature != null && /temperature/i.test(String(e.body || ''))) { S.settings.aiNoTemp = true; save(); const c = Object.assign({}, b); delete c.temperature; return aiRaw(c); } throw e; } };
  if (S.settings.aiNoThinkOff) j = await send(base);
  else { try { j = await send(Object.assign({ thinking: { type: 'disabled' } }, base)); } catch (e) { if (e.code === 400 && /thinking/i.test(String(e.body || ''))) { S.settings.aiNoThinkOff = true; save(); j = await send(base); } else throw e; } }
  const fix = o => { if (o && typeof o === 'object') Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string' && /^\s*[\[{]/.test(v)) { try { o[k] = JSON.parse(v); } catch (e) {} } }); return o; };
  const u = (j.content || []).filter(c => c.type === 'tool_use').pop(); if (u && u.input && Object.keys(u.input).length) return fix(u.input);
  const txt = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').replace(/```(?:json)?/g, ''), m = txt.match(/\{[\s\S]*\}/);
  if (m) { try { return fix(JSON.parse(m[0])); } catch (e) {} }
  throw new Error(j.stop_reason === 'max_tokens' ? 'Réponse coupée : trop longue' : 'Réponse inattendue (' + (j.stop_reason || '?') + ')' + (txt.trim() ? ' : ' + txt.trim().slice(0, 90) : ''));
}
/* Premier tableau trouvé sous la clé attendue, ou ailleurs dans la réponse */
const arrOf = (j, k) => Array.isArray(j[k]) ? j[k] : Object.values(j).find(Array.isArray) || [];
const aiDetails = () => ui.aiRaw ? `<details style="font-size:12px"><summary class="mut">Détails techniques</summary><pre style="white-space:pre-wrap;word-break:break-all;font-size:11px;max-height:220px;overflow:auto">${esc(ui.aiRaw)}</pre></details>` : '';
/* Fonctions IA activables une à une (en plus de l'interrupteur général) */
const AI_FEATS = [['daily', 'Dépenses du quotidien', 'Claude Haiku'], ['news', 'Bourse · Évolution expliquée', 'Claude Sonnet'], ['mix', 'Bourse · Avis sur la répartition', 'Claude Sonnet'], ['wrap', 'Bourse · Le pourquoi de la semaine', 'Claude Sonnet'], ['wrapNum', 'Bourse · Chiffre marquant de la semaine', 'Claude Sonnet'], ['abos', 'Abonnements · Avis', 'Claude Sonnet'], ['repr', 'Reprendre le passé', 'Claude Sonnet']];
const aiF = k => aiReady() && (S.settings.aiF || {})[k] !== false;
function aiErrText(e) {
  if (e && e.cut) return 'Vous avez coupé l\'accès à Claude (Réglages › Accès à Internet).';
  const c = e && e.code, b = String(e && e.body || ''); let m = ''; try { m = JSON.parse(b).error.message || ''; } catch (x) {}
  if (c === 401) return 'Clé refusée par Anthropic. Vérifiez-la ou créez-en une nouvelle.';
  if (c === 403) return 'Cette clé n\'a pas accès au modèle ' + AI_NAME + '.';
  if (c === 429) return 'Trop de demandes pour le moment. Réessayez dans une minute.';
  if (c === 529 || c === 503) return 'Le service d\'Anthropic est surchargé. Réessayez plus tard.';
  if (c === 400 && /credit/i.test(m)) return 'Crédit épuisé sur votre compte Anthropic.';
  if (c === 0) return 'Pas de connexion à Anthropic.';
  return (m || (e && e.message) || 'Erreur inconnue').slice(0, 140);
}
