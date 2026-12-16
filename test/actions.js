/* Preuve du découpage de A : les actions de deux app.js assemblés ont-elles le même texte, une à une ? node test/actions.js ancien.js nouveau.js (acorn installé à part, comme test/blocs.js). */
const acorn=require('acorn'),walk=require('acorn-walk'),fs=require('fs');
const props=f=>{const src=fs.readFileSync(f,'utf8'),ast=acorn.parse(src,{ecmaVersion:2022}),out=[];
 const tk=s=>[...acorn.tokenizer(s,{ecmaVersion:2022})].map(t=>s.slice(t.start,t.end)).join(' ');
 walk.full(ast,n=>{ if(n.type==='VariableDeclarator'&&n.id.name==='A'&&n.init&&n.init.type==='ObjectExpression') n.init.properties.forEach(p=>out.push(tk(src.slice(p.start,p.end))));
  if(n.type==='CallExpression'&&n.callee.type==='MemberExpression'&&n.callee.object.name==='Object'&&n.callee.property.name==='assign'&&n.arguments[0].name==='A') n.arguments[1].properties.forEach(p=>out.push(tk(src.slice(p.start,p.end))));});
 return out.sort();};
const a=props(process.argv[2]),b=props(process.argv[3]);
console.log('actions', a.length, b.length, a.length===b.length&&a.every((x,k)=>x===b[k])?'identiques (texte de chaque action)':'DIFFÉRENTES');
