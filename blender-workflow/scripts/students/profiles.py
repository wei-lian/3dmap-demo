"""Six adult campus visitors. Measurements in metres, face targets in MakeHuman units."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Profile:
    key: str
    gender: str
    height: float
    build: float
    proportions: float
    hair: str
    brow: int
    style: str
    accessory: str
    face: dict


PROFILES = [
    Profile('yan', 'male', 1.79, .97, .41, 'short01', 1, 'knit', 'glasses', {
        'head-oval': .32, 'chin-width-decr': .23, 'head-fat-decr': .14, 'eye-scale-incr': .12,
        'mouth-angles-up': .35, 'nose-scale-depth-incr': .16, 'eyebrows-trans-up': .11}),
    Profile('he', 'female', 1.66, .98, .48, 'bob01', 4, 'knit', 'glasses', {
        'head-round': .30, 'eye-scale-incr': .16, 'eye-height2-incr': .14, 'mouth-angles-up': .4,
        'mouth-lowerlip-volume-incr': .16, 'chin-width-decr': .35, 'nose-point-up': .13}),
    Profile('chuan', 'male', 1.84, 1.055, .57, 'short04', 9, 'tee', 'audio', {
        'head-square': .46, 'chin-prominent-incr': .18, 'mouth-scale-horiz-incr': .18,
        'mouth-angles-up': .23, 'cheek-bones-incr': .14, 'eye-corner2-up': .12, 'eyebrows-angle-up': .16}),
    Profile('qing', 'female', 1.71, 1.03, .70, 'ponytail01', 3, 'tee', 'audio', {
        'head-diamond': .25, 'cheek-bones-incr': .2, 'chin-width-decr': .20, 'mouth-angles-up': .48,
        'nose-nostrils-width-decr': .21, 'eye-scale-incr': .10, 'eye-corner2-up': .15}),
    Profile('chen', 'male', 1.76, 1.01, .35, 'short02', 8, 'coat', 'none', {
        'head-invertedtriangular': .30, 'head-age-incr': .09, 'nose-scale-horiz-decr': .15,
        'chin-width-incr': .2, 'mouth-angles-up': .31, 'eye-height2-incr': .16, 'mouth-upperlip-volume-incr': .15}),
    Profile('yue', 'female', 1.69, .95, .61, 'long01', 5, 'coat', 'none', {
        'head-oval': .44, 'head-scale-horiz-decr': .12, 'chin-height-decr': .17, 'mouth-scale-horiz-decr': .11,
        'mouth-angles-up': .3, 'nose-scale-depth-incr': .13, 'eye-scale-incr': .17, 'eyebrows-trans-up': .18})
]

CLOTHING = {'knit': 'male_casualsuit01', 'tee': 'male_casualsuit06', 'coat': 'male_casualsuit05'}


def targets(person):
    """左右眼和颧骨对称调整，避免眼球和眉毛与脸部错位。"""
    yield f'asian-{person.gender}-young', 1.
    yield f'{person.gender}-young-averagemuscle-averageweight-idealproportions', person.proportions
    for key, factor in person.face.items():
        for prefix in (['l-', 'r-'] if key.startswith(('eye-', 'cheek-')) else ['']):
            yield prefix + key, factor
