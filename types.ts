
export interface JokeResponse {
  jokes: string[];
}

export enum AppState {
  IDLE,
  LISTENING,
  LOADING,
  SPEAKING,
  ERROR,
}
