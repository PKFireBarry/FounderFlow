// Same shape as Firestore's Timestamp, including how it turns into JSON.
export class Timestamp {
  _seconds: number;
  _nanoseconds: number;
  constructor(seconds: number, nanoseconds: number) {
    this._seconds = seconds;
    this._nanoseconds = nanoseconds;
  }
  get seconds() {
    return this._seconds;
  }
  get nanoseconds() {
    return this._nanoseconds;
  }
  static fromMillis(ms: number) {
    const seconds = Math.floor(ms / 1000);
    return new Timestamp(seconds, Math.round((ms - seconds * 1000) * 1e6));
  }
  static fromDate(date: Date) {
    return Timestamp.fromMillis(date.getTime());
  }
  static now() {
    return Timestamp.fromMillis(Date.now());
  }
  toMillis() {
    return this._seconds * 1000 + Math.floor(this._nanoseconds / 1e6);
  }
  toDate() {
    return new Date(this.toMillis());
  }
}
