export type GreetingMark = {
  day: string;
  count: number;
};

export type FriendlinkEmployee = {
  id: string;
  firstName: string;
  lastName: string;
  startedOn: string;
  birthday: string;
  phone: string;
  email: string;
  nationality: string;
  photo: string;
  note: string;
  calamity: string;
  greetings: GreetingMark[];
};

export type FriendlinkDependencia = {
  id: string;
  name: string;
  createdAt: string;
  employees: FriendlinkEmployee[];
};

export type FriendlinkDirectory = {
  dependencias: FriendlinkDependencia[];
};

export type EmployeeInput = {
  firstName: string;
  lastName: string;
  startedOn: string;
  birthday: string;
  phone?: string;
  email?: string;
  nationality?: string;
  photo?: string;
};

export type ImportRowError = {
  row: number;
  message: string;
};
