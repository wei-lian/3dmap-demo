"""Measurements in metres. All three ages share a rig convention, not a scaled skeleton."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Size:
    hip: float
    ankle: float
    waist: float
    shoulder: float
    sleeve: float
    elbow: float
    wrist: float
    neck: float
    head: float
    hip_width: float
    hand: float
    stride: float
    run: float
    scale: float = 1.

    @property
    def eye(self):
        return (self.neck + .225*self.head - self.rest_drop)*self.scale

    @property
    def rest_drop(self):
        return (self.hip-self.ankle)*.023

    @property
    def knee(self):
        return (self.hip+self.ankle)*.5

    @property
    def height(self):
        return (self.neck + .88*self.head - self.rest_drop)*self.scale


SIZES = {
    'child': Size(.41,.06,.508,.68,.147,.54,.408,.82,1.,.078,.093,.602,.91,.81),
    'student': Size(.742,.068,.868,1.092,.151,.857,.642,1.216,.538,.078,.138,1.07,1.58),
    'adult': Size(.904,.074,1.034,1.335,.169,1.046,.794,1.455,.378,.083,.162,1.31,1.89)
}
