export default function () {
  this.route("arcade");
  this.route("arcadeGame", { path: "/arcade/:game_key" });
}
