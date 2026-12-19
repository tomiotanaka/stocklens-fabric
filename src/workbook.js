// Structured clones keep Map identities, signed quantities, and document keys intact.
function openBook() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('stocklens-local-v1', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('books')
      req.result.createObjectStore('meta')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(Error('別のタブを閉じてください'))
  })
}

async function transact(mode, fn) {
  const db = await openBook()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(['books', 'meta'], mode)
      let out, failure
      tx.oncomplete = () => resolve(out)
      tx.onabort = () => reject(failure || tx.error || Error('保存できません'))
      fn(tx.objectStore('books'), tx.objectStore('meta'), value => { out = value },
        error => { failure = error; tx.abort() })
    })
  } finally {
    db.close()
  }
}

export function loadBook(name, sample = false) {
  return transact(name === undefined ? 'readonly' : 'readwrite', (books, meta, done) => {
    const keys = books.getAllKeys()
    const last = meta.get('last')
    last.onsuccess = () => {
      const company = name ?? last.result ?? ''
      const names = keys.result
      if (sample || !names.includes(company)) return done({ names, company: sample ? '' : company })
      const read = books.get(company)
      read.onsuccess = () => {
        if (name !== undefined) meta.put(company, 'last')
        done({ ...read.result, company, names })
      }
    }
  })
}

// An atomic revision check also blocks stale tabs after a delete and re-create.
export function writeBook(company, expected, snapshot) {
  if (snapshot && snapshot.data.source !== 'local') throw Error('見本は保存しません')
  return transact('readwrite', (books, meta, done, abort) => {
    const check = books.get(company)
    check.onsuccess = () => {
      if (check.result?.rev !== expected) {
        abort(Error('別の画面で履歴が変わりました。再読み込みしてからやり直してください。'))
        return
      }
      const rev = snapshot ? crypto.randomUUID() : undefined
      if (snapshot) {
        books.put({ ...snapshot, rev }, company)
        meta.put(company, 'last')
      } else {
        books.delete(company)
        const last = meta.get('last')
        last.onsuccess = () => { if (last.result === company) meta.delete('last') }
      }
      const keys = books.getAllKeys()
      keys.onsuccess = () => done({rev, names: keys.result})
    }
  })
}

export function overview(data, month, site = '') {
  const months = new Map(), offices = new Map(), products = new Map()
  function count(map, key, row) {
    if (!map.has(key)) map.set(key, {key, rows:0, differences:0, net:0, gross:0, missing:false, skus:new Set(), sites:new Set()})
    const x = map.get(key)
    x.rows++
    if (!row.qty && !row.amount) return
    x.differences++
    x.skus.add(row.sku)
    x.sites.add(row.site)
    if (row.amount == null || !Number.isSafeInteger(x.gross + Math.abs(row.amount))) x.missing = true
    else { x.net += row.amount; x.gross += Math.abs(row.amount) }
  }
  for (const row of data.inventory.values()) {
    if (site && site !== row.site) continue
    count(months, row.month, row)
    if (row.month !== month) continue
    count(offices, row.site, row)
    count(products, row.sku, row)
    products.get(row.sku).name = row.name
  }
  const rank = map => [...map.values()].sort((a,b)=> b.differences-a.differences || a.key.localeCompare(b.key,'ja'))
  return {
    months: [...months.values()].sort((a,b)=>a.key.localeCompare(b.key)),
    offices: rank(offices), products: rank(products),
  }
}
