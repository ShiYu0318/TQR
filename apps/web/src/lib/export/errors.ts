// The export's own errors. They cross the worker boundary with only their name and message (see messages.ts).

/** a message already written for the user */
export class Notice extends Error {
  name = "Notice";
}

/** the mesh library or its worker could not be loaded */
export class LibraryError extends Error {
  name = "LibraryError";
}
