// Cache trong bộ nhớ có hạn dùng (TTL) và giới hạn số mục (bỏ mục ít dùng nhất).
// get(key, load): nhiều người hỏi cùng một khóa cùng lúc thì chỉ gọi load() một lần,
// những người còn lại chờ chung kết quả đó (tránh dồn hàng loạt request lên Shopee).
class TtlCache {
  constructor({ ttl, max = 1000, staleOnError = 0 } = {}) {
    this.ttl = ttl;
    this.max = max;
    this.staleOnError = staleOnError; // Shopee lỗi thì vẫn trả kết quả cũ thêm chừng này ms
    this.map = new Map(); // key -> { t, data } (thứ tự Map = thứ tự dùng gần nhất)
    this.pending = new Map(); // key -> Promise đang tải
    this.stats = { hit: 0, miss: 0, shared: 0, stale: 0 };
    this.gen = 0; // tăng khi clear(): kết quả của lần tải bắt đầu trước đó không được lưu lại
  }

  peek(key) {
    const e = this.map.get(key);
    if (!e) return undefined;
    this.map.delete(key); this.map.set(key, e); // đánh dấu vừa dùng
    return e;
  }

  set(key, data) {
    this.map.delete(key);
    this.map.set(key, { t: Date.now(), data });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }

  async get(key, load) {
    const e = this.peek(key);
    if (e && Date.now() - e.t < this.ttl) { this.stats.hit++; return e.data; }
    const running = this.pending.get(key);
    if (running) { this.stats.shared++; return running; }
    this.stats.miss++;
    const gen = this.gen;
    const p = (async () => {
      try {
        const data = await Promise.resolve().then(load); // lỗi đồng bộ cũng thành Promise bị từ chối
        if (gen === this.gen) this.set(key, data);
        return data;
      } catch (err) {
        if (e && Date.now() - e.t < this.ttl + this.staleOnError) { this.stats.stale++; return e.data; }
        throw err;
      } finally {
        if (this.pending.get(key) === p) this.pending.delete(key);
      }
    })();
    this.pending.set(key, p);
    return p;
  }

  clear() { this.map.clear(); this.pending.clear(); this.gen++; }
  get size() { return this.map.size; }
}

module.exports = TtlCache;
