/** Whether the room is visible on public browse / contact unlock (either legacy flag). */
export function roomDisplayedOnWebsite(room: {
  listedForRent?: boolean;
  readyToRent?: boolean;
}): boolean {
  return room.listedForRent === true || room.readyToRent === true;
}
