// Leitura e escrita de bytes (sempre little-endian).

export const lerU24 = (b, i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
export const lerU32 = (b, i) => (lerU24(b, i) | (b[i + 3] << 24)) >>> 0;
export const lerTexto = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

export class Escritor {
  #bytes = [];

  get tamanho() { return this.#bytes.length; }

  u8(...valores) { for (const v of valores) this.#bytes.push(v & 0xff); }
  u16(...valores) { for (const v of valores) this.u8(v, v >> 8); }
  u24(v) { this.u8(v, v >> 8, v >> 16); }
  u32(v) { this.u8(v, v >> 8, v >> 16, v >> 24); }
  f32(...valores) { for (const v of valores) this.u8(...new Uint8Array(new Float32Array([v]).buffer)); }
  texto(s) { for (const c of s) this.u8(c.charCodeAt(0)); }
  repetir(v, vezes) { for (let i = 0; i < vezes; i++) this.u8(v); }

  /** Reserva `n` bytes e devolve uma função que os preenche depois. */
  reservar(n) {
    const inicio = this.tamanho;
    this.repetir(0, n);
    return (v) => { for (let i = 0; i < n; i++) this.#bytes[inicio + i] = (v >> (8 * i)) & 0xff; };
  }

  finalizar() { return Uint8Array.from(this.#bytes); }
}
