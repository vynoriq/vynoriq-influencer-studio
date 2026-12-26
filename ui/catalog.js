/* Everything the studio can choose from. Used by the window and by the main process. {she} {her} {herself} follow the character. */
(function (root) {
  const cast = {
    lina: { name: 'Lina', age: 27, look: 'a Mediterranean woman with shoulder-length wavy light brown hair and freckles' },
    noor: { name: 'Noor', age: 29, look: 'an Arab woman with a neat cream hijab and brown eyes, always in long sleeves' },
    maya: { name: 'Maya', age: 26, look: 'a Black woman with big natural curly hair' },
    emi: { name: 'Emi', age: 31, look: 'an East Asian woman with a straight black chin-length bob' },
    leo: { name: 'Leo', age: 28, man: true, look: 'a Latin American man with short dark curly hair and light stubble' },
    adam: { name: 'Adam', age: 34, man: true, look: 'a South Asian man with short black hair and a trimmed beard' },
  };
  const places = {
    kitchen: ['Kitchen', 'in a bright cosy home kitchen with wooden shelves, plants and morning sun'],
    cafe: ['Coffee shop', 'in a warm coffee shop with wooden tables, pendant lamps and plants'],
    beach: ['Beach', 'on a wide sandy beach with turquoise water and palm trees at golden hour'],
    rooftop: ['Rooftop', 'on a city rooftop terrace at sunset with the skyline and warm bulb lights behind'],
    neon: ['Neon street', 'on a rainy night city street with pink and blue neon reflections'],
    street: ['Old town', 'in a colourful old town street with painted houses and flower pots'],
    studio: ['Photo studio', 'in a photo studio in front of a coral pink paper backdrop'],
    bedroom: ['Bedroom', 'in a stylish cosy bedroom with string lights and a big window'],
    park: ['Park', 'on a green park path with big trees in soft afternoon light'],
    market: ['Market', 'in a lively outdoor market lane with fruit stalls and fabric canopies'],
    desert: ['Desert', 'on golden desert dunes at sunset under a soft pink sky'],
    gym: ['Gym', 'in a modern gym with weights, mirrors and big windows'],
    mountain: ['Mountains', 'at a mountain viewpoint with pine trees, a lake and snowy peaks behind'],
    mall: ['Mall', 'in a bright modern shopping mall walkway with a glass roof'],
  };
  const outfits = {
    casual: ['Everyday', 'a white t-shirt, light blue jeans and white sneakers'], street: ['Streetwear', 'an oversized black hoodie, cargo trousers and chunky sneakers'],
    summer: ['Summer', 'a long flowing coral summer dress', 'a coral linen shirt and light beige trousers'], office: ['Office', 'a beige blazer, a white shirt and dark trousers'],
    sport: ['Sport', 'a teal track jacket, black sports leggings and running shoes', 'a teal track jacket, black track trousers and running shoes'], shalwar: ['Shalwar kameez', 'an embroidered emerald green shalwar kameez with a dupatta', 'a plain emerald green shalwar kameez for men'],
    evening: ['Evening', 'an elegant long navy blue evening dress', 'a navy blue velvet jacket, a white shirt and black trousers'], winter: ['Winter', 'a camel wool coat, a cream knitted sweater and a scarf'],
    suit: ['Suit', 'a well cut navy blue suit with a white shirt'], kurta: ['Kurta', 'an off-white cotton kurta with trousers and a light scarf', 'an off-white cotton kurta with a brown waistcoat and trousers'],
  };
  const moves = {
    dance: ['Dance', 'music', 'Sways, turns, smiles', ['To a steady beat {she} sways gently, moves {her} shoulders and hands in a light happy dance and smiles at the camera.', '{She} does one slow graceful full turn so {her} clothes swing softly, then faces the camera again with a big smile.', '{She} claps softly to the beat, takes two small dance steps to the side and laughs.']],
    walk: ['Walk', 'move', 'Comes closer, looks back', ['{She} walks slowly toward the camera with a relaxed confident step and smiles.', '{She} turns to the side, looks back over {her} shoulder at the camera with a half smile, then faces the camera.', '{She} looks around the place happily, then looks into the lens and laughs softly.']],
    outfit: ['Show the outfit', 'shirt', 'Turns, shows the fabric', ['{She} looks down at {her} outfit, smooths the fabric with both hands and smiles at the camera.', '{She} turns slowly all the way round to show the outfit from every side.', '{She} poses with one hand on {her} hip, shifts {her} weight and gives a confident nod.']],
    hello: ['Say hello', 'hand', 'Waves at the camera', ['{She} looks into the camera, smiles warmly and waves hello with one hand.', '{She} tilts {her} head, laughs and points at the camera in a friendly way.', '{She} blows a light kiss to the camera and waves goodbye with a smile.']],
    selfie: ['Selfie mood', 'camera', 'Close face, natural smiles', ['Phone selfie view. {She} tilts {her} head slowly, raises one eyebrow, then smiles.', 'Phone selfie view. {She} runs one hand over {her} hair, looks away, then looks back into the lens with a slow smile.', 'Phone selfie view. {She} closes {her} eyes for a moment, breathes in, then opens them and laughs.']],
    chill: ['Just relax', 'sun', 'Breeze, calm, real life', ['A light breeze moves {her} hair and clothes. {She} looks into the distance, calm and happy.', '{She} slowly turns {her} face to the light, breathes out and smiles gently.', '{She} looks at the camera, gives a small laugh and looks away again.']],
  };
  moves.friends = ['With a friend', 'users', 'Two people laugh and pose', ['The two friends look at each other, laugh and then smile at the camera, shoulders close together.', 'The two friends sway gently together to the beat, then both look into the camera and laugh.', 'The friend on the left smiles at the other one, then both turn to the camera with happy smiles.']];
  // ready ideas with a finished demo video in ui/demo; every one was made with this app's own steps
  const ideas = { emi_walk: ['Old town walk', 'emi', 'walk', 'street', 'summer', 'pink'], noor_hello: ['Morning coffee hello', 'noor', 'hello', 'cafe', 'winter'], leo_walk: ['Neon night walk', 'leo', 'walk', 'neon', 'street'], maya_dance: ['Beach dance', 'maya', 'dance', 'beach', 'summer'], adam_chill: ['Desert calm', 'adam', 'chill', 'desert', 'kurta'] };
  // the movement videos that come with the app (AI-made too)
  const steps = { move_dance: ['Easy dance', ''], move_walk: ['Street walk', 'leo'] };
  // finished videos of an invented character, made with Wan Animate, the model behind Copy a video. same = one dance video, three looks
  const same = { same_skirt: 'Long skirt, evening', same_denim: 'Denim, living room', same_teal: 'Teal set, bedroom' };
  const shown = { my_jacket: 'Dance in a jacket', my_glasses: 'Close-up with glasses', my_laugh: 'A real laugh' };
  const colours = { '': ['As it is', ''], black: ['Black', '#1c1c1e'], white: ['White', '#f5f5f2'], cream: ['Cream', '#eadfc8'], red: ['Red', '#c22a2f'], pink: ['Pink', '#ef8fb0'], orange: ['Orange', '#ea7a2c'], yellow: ['Mustard yellow', '#dba62b'], green: ['Bottle green', '#1f5c43'], teal: ['Teal', '#1f8a8a'], blue: ['Royal blue', '#2c55c9'], navy: ['Navy blue', '#1f2c52'], purple: ['Lilac purple', '#9a7cc9'], brown: ['Chocolate brown', '#5f3d2a'] };
  const skin = { any: ['Any', ''], fair: ['Fair', 'fair skin'], light: ['Light brown', 'warm light brown skin'], brown: ['Brown', 'medium brown skin'], deep: ['Deep brown', 'deep brown skin'] };
  const body = { average: ['Average', 'average build'], slim: ['Slim', 'slim build'], athletic: ['Athletic', 'athletic build'], plus: ['Plus size', 'plus-size build'] };
  const music = { none: ['No music', ''], pop: ['Happy pop', 'upbeat happy pop instrumental, bright synths, claps, catchy melody, modern studio production', 116], lofi: ['Lo-fi chill', 'lofi hip hop instrumental, warm electric piano, soft drums, vinyl texture, relaxed', 82], desi: ['Desi beat', 'Pakistani desi pop instrumental, dhol and tabla groove, tumbi hook, hand claps, festive', 104], luxe: ['Fashion house', 'deep house fashion runway instrumental, punchy kick, smooth bass, elegant pads', 122] };
  const looks = { us: ['American', 'North American'], uk: ['British', 'British'], la: ['Latin American', 'Latin American'], me: ['Middle Eastern', 'Middle Eastern'], sa: ['South Asian', 'South Asian'], ea: ['East Asian', 'East Asian'], af: ['African', 'African'], eu: ['European', 'Southern European'] };
  const hair = { wavy: ['Long wavy', 'long loose wavy dark hair'], straight: ['Long straight', 'long straight dark hair'], curly: ['Curly', 'big natural curly hair'], bob: ['Short bob', 'a chin-length straight bob'], short: ['Short', 'short neat dark hair'], blonde: ['Blonde', 'shoulder-length blonde hair'], red: ['Red', 'wavy copper red hair'], hijab: ['Hijab', 'a simple plain cotton hijab covering all the hair'] };
  const REAL = ' Real casual vertical phone photo, natural light, real skin texture with pores, natural fabric creases, both hands empty, no text, no logos.';
  const say = (t, man) => String(t).replace(/\{(she|her|herself)\}/gi, (_m, w) => { const r = (man ? { she: 'he', her: 'his', herself: 'himself' } : { she: 'she', her: 'her', herself: 'herself' })[w.toLowerCase()]; return w[0] === w[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r; });
  const SEX = /\b(nud\w*|naked|topless|lingerie|underwear|bikini\w*|sex\w*|porn\w*|nsfw|erotic\w*|strip(per|ping|tease)|undress\w*|see[- ]through)\b/i;
  const YOUNG = /\b(child\w*|kids?|teen\w*|school\s?(girl|boy)\w*|minors?|underage|little (girl|boy)|young (girl|boy)|toddler|baby)\b/i;
  const problem = (t) => (SEX.test(t || '') ? 'Sexual or nude content cannot be made here. Describe normal clothes.' : YOUNG.test(t || '') ? 'Only adults can be in these videos.' : '');
  const api = { ideas, steps, same, shown, colours, skin, body, cast, places, outfits, moves, music, looks, hair, REAL, say, problem };
  if (typeof module !== 'undefined') module.exports = api; else root.CAT = api;
})(this);
