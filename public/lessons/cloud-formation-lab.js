/* Cloud Formation Lab — lesson sheet content for cc-lesson.js.
 * Student wording is Josh's (Lesson Planning project, Dec 24–25 2026).
 * The sheet is printed from `parts` (A–F, each one standing alone) in two named groups; assemble() at the end of
 * this file decides what else prints with a given choice of parts: title, opening, definitions, conclusion, closing questions. Tool-table answers are not stored here:
 * blocks with `ans` are filled on the teacher copy from the tool's own readouts (lessonAnswers() in
 * cloud_formation_lab.html). Blocks with `key` carry answers that do not depend on the tool.
 * Line drawings are in `figures` at the end of this file. Photographs and outside charts go in
 * lessons/cloud-formation-lab/<id>.png or .jpg; a missing picture prints as a labeled frame. */
(window.CC_LESSONS = window.CC_LESSONS || {})['cloud-formation-lab'] = {
  title: 'Cloud Formation Lab',
  course: 'Earth & Space Science',
  imgDir: 'lessons/cloud-formation-lab/',
  link: 'contextclimate.io/earthandspace/cloud-formation-lab?lesson=1',
  groups: [{ id: 'vapor', label: 'Water Vapor in the Air' }, { id: 'cloud', label: 'From Rising Air to Cloud' }],
  /* opening paragraph and pictures: printed when any of Parts D, E, F is */
  intro: [
    { t: 'p', text: 'The formation of clouds in the atmosphere requires that certain conditions are met. Often, it is rising air that is associated with changes in the air\u2019s capacity to hold water vapor. We have discussed the conditions that lead to convection currents and the formation of sea breezes. These rising currents of air are often visible in the atmosphere as lines of cumulus clouds. A diagram and satellite image of this phenomenon over Long Island are shown below.' },
    { t: 'img', ids: ['sea-breeze', 'satellite'], caps: ['sea-breeze diagram', 'satellite image of cumulus lines over Long Island'], credits: [null, 'Satellite image: NASA MODIS'], h: 132 }
  ],
  link: [
    { t: 'p', text: 'Open the Cloud Formation Lab: **contextclimate.io/earthandspace/cloud-formation-lab?lesson=1**' }
  ],
  /* printed inside Part A ({ t: 'defs' }); at the top of the sheet, with the dewpoint depression line, when Part A is left out */
  defs: [
    { t: 'p', text: '**Saturation:** the condition in which air contains the maximum amount of water vapor possible at a given temperature.' },
    { t: 'p', text: '**Relative humidity:** the ratio of the actual amount of water vapor in the air to the maximum amount the air can hold at a given temperature, expressed as a percent.' },
    { t: 'p', text: '**Dewpoint temperature:** the temperature to which air must be cooled in order to reach **saturation** (when relative humidity equals 100%).' },
    { t: 'p', text: 'Although dewpoint is not measured directly, it is a strong indicator of the **actual amount of water vapor** in the air. **Higher dewpoint temperatures indicate more water vapor in the atmosphere.**' }
  ],
  depression: [
    { t: 'p', text: 'Dewpoint depression = air temperature \u2212 dewpoint' }
  ],
  parts: [
  { id: 'a', group: 'vapor', label: 'A \u00b7 Water vapor capacity', blocks: [
    { t: 'part', text: 'Part A: The capacity of air to hold water vapor is temperature dependent.' },
    { t: 'sub', text: 'Beaker Demonstration: Air Temperature and Water Vapor Capacity' },
    { t: 'step', text: 'Open the Capacity tab and choose the Beaker view.' },
    { t: 'step', text: 'Set Water vapor to 6.0 g/kg and leave it there.' },
    { t: 'step', text: 'Set each air temperature and complete the table.' },
    { t: 'tbl', ans: 'a1', head: ['Air temperature (°C)', 'Maximum water vapor (g/kg)', 'Water vapor in the air (g/kg)', 'Relative humidity (%)', 'Dewpoint (°C)'],
      rows: [['30', null, '6.0', null, null], ['20', null, '6.0', null, null], ['10', null, '6.0', null, null]] },
    { t: 'step', text: 'Turn on Compare 10° · 20° · 30°.' },
    { t: 'p', text: 'Record your observations of the beaker demonstration on the diagram below. Shade the water vapor in each beaker.' },
    { t: 'beakers', ans: 'beak', sizes: [{ l: '10°C', w: 46, h: 44 }, { l: '20°C', w: 62, h: 74 }, { l: '30°C', w: 82, h: 112 }] },
    { t: 'sub', text: 'Important ideas to remember during this demonstration:' },
    { t: 'bul', items: [
      'The size of each beaker represents the maximum amount of water vapor air can contain at a specific temperature. (Larger beaker = warmer air; smaller beaker = cooler air.)',
      'The amount of water represents the actual amount of water vapor in the air and remains constant throughout the demonstration.',
      'Temperature is the only variable changing in this demonstration.'] },
    { t: 'q', n: 1, lines: 2, text: 'Describe how changes in air temperature affect the capacity of air to hold water vapor, as represented by the size of the beaker.' },
    { t: 'defs' },
    { t: 'q', n: 2, lines: 3, text: 'Which container, if any, would be said to represent air with the highest relative humidity? Explain your reasoning using the relationship between actual water vapor and capacity.' },
    { t: 'q', n: 3, lines: 3, text: 'Which container, if any, would be said to represent air with the highest dewpoint temperature? Explain your reasoning.' },
    { t: 'step', text: 'Turn off Compare. Keep Water vapor at 6.0 g/kg.' },
    { t: 'step', text: 'Lower the air temperature below 10 °C, one step at a time, until relative humidity reaches 100%.' },
    { t: 'q', n: 4, text: 'Record the readouts when relative humidity first reaches 100%.' },
    { t: 'blanks', ans: 'a4', items: [{ l: 'Air temperature:', u: '°C' }, { l: 'Dewpoint:', u: '°C' }] },
    { t: 'q', lines: 2, text: 'How does the air temperature at saturation compare with the dewpoint?' },
    { t: 'sub', text: 'Dewpoint depression' },
    { t: 'p', text: 'Dewpoint depression = air temperature \u2212 dewpoint' },
    { t: 'step', text: 'Set the air temperature to 20 °C and leave it there.' },
    { t: 'step', text: 'Set each amount of water vapor. Record the dewpoint and relative humidity, then calculate the dewpoint depression.' },
    { t: 'tbl', ans: 'a2', head: ['Air temperature (°C)', 'Water vapor in the air (g/kg)', 'Dewpoint (°C)', 'Dewpoint depression (°C)', 'Relative humidity (%)'],
      rows: [['20', '14.7', null, null, null], ['20', '10.6', null, null, null], ['20', '7.6', null, null, null], ['20', '3.8', null, null, null]] },
    { t: 'q', n: 5, lines: 1, text: 'Each time you lowered the amount of water vapor, what happened to the dewpoint?' },
    { t: 'q', n: 6, text: 'Complete the sentence: The smaller the dewpoint depression, the ______________ the relative humidity, and the ______________ the air is to saturation.', key: 'higher (greater) · closer'  },
    { t: 'p', text: 'The chart below shows the weather data collected at 3 cities at the same time.' },
    { t: 'given', w: 330, head: ['City', 'Temp (°F)', 'Dewpoint (°F)', 'Relative Humidity'], rows: [['A', '37', '20', '50%'], ['B', '28', '25', '88%'], ['C', '45', '36', '71%']] },
    { t: 'q', n: 7, lines: 3, text: 'Which city has the most water vapor present in the atmosphere? How can you tell?' },
    { t: 'q', n: 8, lines: 3, text: 'Which city\u2019s air is closest to being completely saturated with water vapor? How can you tell?' },
    { t: 'p', text: 'For question 9 refer to the table below which shows how different dewpoint values feel to human beings.' },
    { t: 'img', id: 'dew-point-scale', cap: '\u201cDew Point Scale vs How It Feels\u201d chart, National Weather Service', h: 222, w: 396 },
    { t: 'p', text: 'Two days have the same air temperature of 80°F.', gap: 3 },
    { t: 'p', text: '**Day 1 has a dewpoint of 54°F**', gap: 3 },
    { t: 'p', text: '**Day 2 has a dewpoint of 72°F**' },
    { t: 'q', n: 9, lines: 3, text: 'Using the chart, describe how each day would feel to a person outdoors and explain why dewpoint is a better indicator of comfort than air temperature alone.' },
  ] },
  { id: 'b', group: 'vapor', label: 'B \u00b7 Through a day', blocks: [
    { t: 'part', text: 'Part B: Air temperature, dewpoint and relative humidity through a day' },
    { t: 'step', text: 'In the Capacity tab, choose the 24 Hours view.' },
    { t: 'step', text: 'Set Dewpoint to 10 °C.' },
    { t: 'step', text: 'Press Play and watch one full day.' },
    { t: 'step', text: 'Use the time slider to find the two times in the table. Record the readouts.' },
    { t: 'tbl', ans: 'b1', rowHead: true, cw: [1.7, 1, 1, 1, 1.1, 1], head: ['', 'Time', 'Air temperature (°C)', 'Dewpoint (°C)', 'Dewpoint depression (°C)', 'Relative humidity (%)'],
      rows: [['Highest relative humidity', null, null, null, null, null], ['Lowest relative humidity', null, null, null, null, null]] },
    { t: 'p', text: '**Base your answers to questions 1 and 2 on the 24 Hours view and on your knowledge of Earth science.** The graph shows typical changes in air temperature, relative humidity, and dewpoint temperature over a 24-hour period on a clear calm day.' },
    { t: 'q', n: 1, text: 'Based on the graph, which statements are supported by the data? Check all that apply.' },
    { t: 'check', ans: 'b_q1', items: ['Relative humidity is highest during the early morning hours.', 'Air temperature reaches its maximum value at noon.', 'Relative humidity and air temperature generally show an inverse relationship.',
      'The amount of water vapor in the air increases during the afternoon and evening.', 'Dewpoint temperature remains nearly constant throughout the day.', 'The greatest difference between air temperature and dewpoint occurs in the afternoon.'] },
    { t: 'q', n: 2, text: 'Complete the statement below using information from the graph.' },
    { t: 'p', indent: 20, text: 'Beginning after sunrise, air temperature _____(A)_____, which causes the air\u2019s capacity to hold water vapor to _____(B)_____. Because the amount of water vapor in the air remains nearly constant, the relative humidity _____(C)_____ until mid-afternoon.' },
    { t: 'choices', key: ['increases', 'increase', 'decreases'], head: ['Choices A', 'Choices B', 'Choices C'], rows: [['increases', 'increase', 'increases'], ['decreases', 'decrease', 'decreases']] },
    { t: 'q', n: 3, lines: 3, text: 'Dew and fog are most likely to form near sunrise. Explain why, using evidence from your data table.' }
  ] },
  { id: 'c', group: 'vapor', label: 'C \u00b7 Psychrometer', blocks: [
    { t: 'part', text: 'Part C: Measuring Dewpoint and Relative Humidity' },
    { t: 'p', text: '**Directions:** Run some water over your hands and wave them back and forth until they are dry.' },
    { t: 'q', n: 1, lines: 2, text: 'Describe the change in temperature you feel as you wave your hand back and forth.' },
    { t: 'q', n: 2, lines: 1, text: 'What type of phase change occurs to cause the change in temperature that you felt?' },
    { t: 'given', w: 330, rowHead: true, cw: [2.6, 1], head: ['Properties of Water', ''], rows: [['Heat energy gained during melting', '334 J/g'], ['Heat energy released during freezing', '334 J/g'], ['Heat energy gained during vaporization', '2260 J/g'], ['Heat energy released during condensation', '2260 J/g']] },
    { t: 'q', n: 3, lines: 1, text: 'Does this phase change require energy to be absorbed by water, or does it release energy?' },
    { t: 'q', n: 4, lines: 2, text: 'If you attached a damp cloth to the bulb of a thermometer and waved the thermometer back and forth, what would you expect to happen to the temperature reading on the thermometer?' },
    { t: 'q', n: 5, text: 'From each pair of variables, circle the option that will **increase** the rate of evaporation:' },
    { t: 'circle', key: ['a', 'b', 'a', 'a'], rows: [{ l: 'A', a: 'warmer temperatures', b: 'cooler temperatures' }, { l: 'B', a: 'high humidity', b: 'low humidity' }, { l: 'C', a: 'more surface area', b: 'less surface area' }, { l: 'D', a: 'high wind speed', b: 'low wind speed' }] },
    { t: 'p', text: 'Dewpoint temperature and relative humidity are calculated from more direct measurements that are made using an instrument called a **psychrometer**. A psychrometer consists of two thermometers, one of which is modified by placing a damp cloth around the thermometer\u2019s bulb.' },
    { t: 'img', id: 'psychrometer', cap: 'sling psychrometer with wet bulb and dry bulb labeled', h: 118, w: 400 },
    { t: 'bul', items: [
      'The reading taken on the dry bulb thermometer is called the **dry bulb temperature.**',
      'The reading taken on the wet bulb thermometer is called the **wet bulb temperature.**',
      'The **dry bulb temperature** is higher than the **wet bulb temperature** whenever water is evaporating from the wick, since evaporation requires energy.',
      'The difference between the dry bulb and wet bulb temperatures is known as the **wet bulb depression**.'] },
    { t: 'step', text: 'Open the Psychrometer tab from the lesson link. It loads Samples 1, 2 and 3.' },
    { t: 'step', text: 'For each sample, press Spin. Wait until the wet-bulb reading stops falling, then record both thermometers.' },
    { t: 'step', text: 'Calculate the difference.' },
    { t: 'step', text: 'Turn on Show lookup. Use the Dewpoint / Relative humidity switch to record the dewpoint and the relative humidity.' },
    { t: 'step', text: 'Calculate the dewpoint depression.' },
    { t: 'tbl', ans: 'c1', cw: [0.7, 1.1, 1.1, 1, 1, 1.15, 1.1], head: ['Sample', 'Dry-bulb temperature (°C)', 'Wet-bulb temperature (°C)', 'Difference (°C)', 'Dewpoint (°C)', 'Dewpoint depression (°C)', 'Relative humidity (%)'],
      rows: [['1', null, null, null, null, null, null], ['2', null, null, null, null, null, null], ['3', null, null, null, null, null, null]] },
    { t: 'q', n: 6, lines: 2, text: 'All three samples have the same dry-bulb temperature. As the difference between the two thermometers gets larger, what happens to the relative humidity? What happens to the dewpoint depression?' },
    { t: 'q', n: 7, lines: 3, text: 'Explain why the wet bulb cools more in dry air than in humid air. Use your answer to question 5B.' },
    { t: 'q', n: 8, lines: 3, text: 'In saturated air, what would the two thermometers read compared with each other? What would the dewpoint depression and the relative humidity be?' },
    { t: 'step', text: 'Slide Humidity all the way to humid and press Spin to check your answer to question 8.' },
  ] },
  { id: 'd', group: 'cloud', label: 'D \u00b7 Rising air', blocks: [
    { t: 'part', text: 'Part D: Rising Air & Cloud Formation' },
    { t: 'p', b: true, text: 'A parcel of air moving in a vertical direction (up or down) will experience rapid changes in air pressure. These changes lead to expansion or compression of the air. The Rising Air tab shows how these changes in pressure impact the volume and temperature of an air parcel as it rises or descends.' },
    { t: 'step', text: 'Open the Rising Air tab. Keep Condensation nuclei on.' },
    { t: 'step', text: 'Set Surface temperature to 24 °C and Dewpoint to 12 °C.' },
    { t: 'step', text: 'Record the readouts at the surface (0 m).' },
    { t: 'step', text: 'Press Rise. Stop as close as you can to each altitude in the table and record the readouts.' },
    { t: 'tbl', ans: 'd1', head: ['Altitude (m)', 'Air pressure (hPa)', 'Parcel volume (× surface volume)', 'Temperature (°C)', 'Dewpoint (°C)', 'Relative humidity (%)'],
      rows: [['0', null, null, null, null, null], ['500', null, null, null, null, null], ['1,000', null, null, null, null, null], ['1,500', null, null, null, null, null], ['2,000', null, null, null, null, null]] },
    { t: 'sub', text: 'Complete the statements below using information from your data table.' },
    { t: 'q', n: 1, text: 'As an air parcel rises, the surrounding air pressure _____(A)_____, causing the parcel to _____(B)_____. As a result, the temperature of the air parcel _____(C)_____.' },
    { t: 'choices', key: ['decreases', 'expand', 'decreases'], head: ['Choices A', 'Choices B', 'Choices C'], rows: [['increases', 'expand', 'increases'], ['decreases', 'compress', 'decreases']] },
    { t: 'q', n: 2, text: 'As an air parcel rises, its temperature _____(A)_____. Cooler air can hold _____(B)_____ water vapor. When the air cools to its dewpoint, the air becomes saturated and _____(C)_____ occurs, forming a cloud.' },
    { t: 'choices', key: ['decreases', 'less', 'condensation'], head: ['Choices A', 'Choices B', 'Choices C'], rows: [['increases', 'less', 'evaporation'], ['decreases', 'more', 'condensation']] },
    { t: 'q', n: 3, space: 44, text: 'Use your data table to calculate how much the parcel cooled between the surface and 1,000 m.' },
    { t: 'blanks', ans: 'd3', items: [{ l: 'Between the surface and 1,000 m the parcel cooled about', u: '°C.' }] },
    { t: 'sub', text: 'Why does air cool as it rises?' },
    { t: 'p', text: 'Your data table shows that temperature changes occur even though no heat is added or removed from the air parcel. This is because the air parcel expands as it rises, and this expansion causes the temperature of the air parcel to decrease. As a result, rising air is key to the formation of clouds. This cooling of air due to expansion, and without the removal of heat, is called **adiabatic cooling**.' },
    { t: 'q', n: 4, lines: 2, text: 'Explain how air can become warmer by the same adiabatic process as described above. Explain your reasoning.' },
    { t: 'step', text: 'Press Sink and watch the pressure, volume and temperature readouts to check your answer to question 4.' },
    { t: 'sp', h: 4 },
    { t: 'sub', text: 'Why is warm humid air most likely to rise?' },
    { t: 'p', text: 'According to Avogadro\u2019s law, under the same conditions of temperature and pressure, equal volumes of different gases contain an equal number of molecules. For the atmosphere, the amount of water vapor present has a significant impact on the mass of the air, and therefore also on its density. The image below shows a simplified example for us to consider.' },
    { t: 'img', id: 'molecules', cap: 'dry air and humid air molecule diagram', h: 176, w: 430 },
    { t: 'p', text: 'Each circle represents a gas molecule. The number inside the circle represents that molecule\u2019s weight. Notice the molecular weight of the common gases in the atmosphere varies based on the elements that make up each gas. If you add water vapor to the air, you reduce the numbers of some of the other gases in that volume of air, most commonly Oxygen or Nitrogen.' },
    { t: 'q', n: 5, text: 'Based on the diagram and the description provided, which statements are supported by the model? Check all that apply.' },
    { t: 'check', key: [true, false, true, false, true], items: ['Water vapor molecules have a lower molecular weight than oxygen and nitrogen molecules.', 'Adding water vapor increases the total number of molecules in a given volume of air.', 'When water vapor is added, some oxygen and nitrogen molecules are replaced.',
      'Humid air has a greater average molecular weight than dry air.', 'Dry air and humid air contain the same number of molecules under the same temperature and pressure conditions.'] },
    { t: 'q', n: 6, lines: 4, text: 'Explain why adding water vapor to the air makes the air more likely to rise.' }
  ] },
  { id: 'e', group: 'cloud', label: 'E \u00b7 Cloud base', blocks: [
    { t: 'part', text: 'Part E: Determining Cloud Base Altitude' },
    { t: 'p', text: 'A **cloud** is a visible mass of suspended liquid water droplets and/or ice crystals in the atmosphere. A cloud forms when the air cools to its dewpoint temperature and condensation starts to occur, changing the water vapor in the air into these liquid water droplets. The cloud base is the bottom of a cloud, where these conditions are met.' },
    { t: 'step', text: 'Open the Rising Air tab. Keep Condensation nuclei on.' },
    { t: 'step', text: 'Keep Surface temperature at 24 °C for every row.' },
    { t: 'step', text: 'Set each dewpoint. Record the Cloud base readout, then calculate the dewpoint depression at the surface.' },
    { t: 'tbl', ans: 'e1', w: 400, head: ['Surface temperature (°C)', 'Dewpoint (°C)', 'Dewpoint depression (°C)', 'Cloud base (m)'],
      rows: [['24', '20', null, null], ['24', '16', null, null], ['24', '12', null, null], ['24', '8', null, null]] },
    { t: 'q', n: 1, text: 'Graph your data. Plot dewpoint depression on the x-axis and cloud base on the y-axis. Label both axes with units.' },
    { t: 'graph', w: 375, h: 250 },
    { t: 'q', lines: 2, text: 'Describe the relationship between dewpoint depression at the surface and the altitude of the cloud base.' },
    { t: 'q', n: 2, text: 'A pilot reports a surface temperature of 30 °C and a dewpoint of 22 °C. Use your graph to predict the altitude of the cloud base.' },
    { t: 'blanks', items: [{ l: 'Predicted cloud base:', u: 'm' }] },
    { t: 'step', text: 'Set Surface temperature to 30 °C and Dewpoint to 22 °C. Record the Cloud base readout.' },
    { t: 'blanks', ans: 'e2', items: [{ l: 'Cloud base in the tool:', u: 'm' }] },
    { t: 'step', text: 'Press Rise until the parcel is above the cloud base. Then press Sink.' },
    { t: 'q', n: 3, lines: 3, text: 'What happens to the cloud as the parcel sinks below the cloud base? Explain why.' },
    { t: 'p', text: 'The diagram shows how the cloud base is determined using a graph.' },
    { t: 'img', id: 'cloud-base-graph', cap: '\u201cHow to Use the Graph for Determining Cloud Base Altitude\u201d diagram', h: 214, w: 330 },
    { t: 'q', n: 4, lines: 1, text: 'How does dewpoint change as altitude increases?' },
    { t: 'q', n: 5, lines: 1, text: 'How does the air temperature (dry-bulb temperature) change with increasing altitude?' },
    { t: 'q', n: 6, lines: 3, text: 'Explain why cloud formation begins at a specific altitude rather than gradually throughout the atmosphere.' },
  ] },
  { id: 'f', group: 'cloud', label: 'F \u00b7 Condensation nuclei', blocks: [
    { t: 'part', text: 'Part F: The need for nuclei' },
    { t: 'step', text: 'Open the Rising Air tab.' },
    { t: 'step', text: 'Set Surface temperature to 24 °C and Dewpoint to 12 °C. Keep Condensation nuclei on.' },
    { t: 'step', text: 'Press Rise and let the parcel climb to 2,000 m. Record the first row of the table.' },
    { t: 'step', text: 'Press Sink until the parcel is back at the surface. Turn Condensation nuclei off.' },
    { t: 'step', text: 'Press Rise to 2,000 m again. Record the second row of the table.' },
    { t: 'tbl', ans: 'f1', w: 400, head: ['Condensation nuclei', 'Altitude (m)', 'Relative humidity (%)', 'Cloud present?'],
      rows: [['On', '2,000', null, null], ['Off', '2,000', null, null]] },
    { t: 'q', n: 1, lines: 2, text: 'What is different when there are no condensation nuclei?' },
    { t: 'sub', text: 'The Invisible Seeds of Clouds' },
    { t: 'p', text: 'In one form or another, water is always present in the atmosphere. However, water molecules in the air are too small to easily bond together and form cloud droplets on their own. To form cloud droplets, water molecules require a solid or liquid surface on which they can collect. These surfaces are tiny, most of them only a fraction of a micrometer (one millionth of a meter) across, and they are called **nuclei**.' },
    { t: 'p', text: 'Nuclei are minute solid or liquid particles suspended in the atmosphere. They include smoke particles from fires or volcanoes, ocean spray, and tiny specks of wind-blown soil. These particles attract water molecules and provide a surface on which condensation can begin.' },
    { t: 'p', text: 'When these particles serve as sites for cloud formation, they are called **cloud condensation nuclei**. Cloud condensation nuclei are about one-hundredth the size of a typical cloud droplet, which allows them to remain suspended in the air while still attracting water molecules.' },
    { t: 'p', text: 'As a result, every cloud droplet forms around a tiny particle such as dust, salt, or smoke. Although a cloud droplet contains one of these particles at its center, the droplet itself is made almost entirely of pure water.' },
    { t: 'q', n: 2, text: 'Which statements are supported by the information in the passage? Check all that apply.' },
    { t: 'check', key: [true, false, true, false, true], items: ['Water vapor is always present in the atmosphere.', 'Cloud droplets can form directly from water vapor without any other particles.', 'Very small solid or liquid particles help water molecules form cloud droplets.', 'Cloud condensation nuclei are made only of dust.', 'Every cloud droplet forms around a tiny particle.'] },
    { t: 'q', n: 3, text: 'According to the passage, cloud condensation nuclei are about __________ the size of a typical cloud droplet.', key: 'one-hundredth' },
    { t: 'q', lines: 2, text: 'Explain why particles of this size are able to remain suspended in the atmosphere.' },
    { t: 'q', n: 4, lines: 3, text: 'In one or two sentences, summarize the role of cloud condensation nuclei in cloud formation.' },
  ] }
  ],
  /* printed after the last cloud part when any of Parts D, E, F is */
  conclusion: [
    { t: 'part', text: 'Conclusion' },
    { t: 'p', lead: true, text: 'Fill in the blanks in the statement below which describes the typical process by which clouds are formed.' },
    { t: 'p', text: 'Rising air __________________ and __________________. Once the temperature of the rising air reaches the __________________, ___________________ occurs and a cloud is formed.', gap: 4 },
    { t: 'blanks', teacherOnly: true, key: ['expands', 'cools', 'dewpoint', 'condensation'], bw: 78, items: [{ l: '' }, { l: '' }, { l: '' }, { l: '' }] },
    { t: 'q', n: 1, lines: 4, text: 'Air flowing over a mountain rises on one side and sinks on the other. On which side do clouds form, and on which side is the air drier? Explain your reasoning.' }
  ],
  /* each closing question prints when every part it needs is printed; they are numbered in the order they print */
  closing: [
  { needs: ['a'], blocks: [
    { t: 'cq', credits: '[2 credits]' },
    { t: 'p', text: 'The table shows weather data collected at three stations at the same time.' },
    { t: 'given', w: 400, head: ['Station', 'Air temperature (°C)', 'Dewpoint (°C)', 'Relative humidity (%)'], rows: [['X', '27', '12', '39'], ['Y', '9', '8', '93'], ['Z', '21', '17', '78']] },
    { t: 'p', text: 'A student claims that the air at Station Y contains the most water vapor because Station Y has the highest relative humidity.' },
    { t: 'q', lines: 6, text: 'Use data from the table to explain why the student\u2019s claim is incorrect. In your answer, identify the station whose air contains the most water vapor and explain what the high relative humidity at Station Y actually shows.' },
    { t: 'guide', items: [
      { t: 'Allow 1 credit for identifying Station Z as having the most water vapor and supporting it with dewpoint data. Acceptable responses include:' },
      { lv: 1, t: 'Station Z has the highest dewpoint (17 °C), and a higher dewpoint means more water vapor.' },
      { lv: 1, t: 'Station Y\u2019s dewpoint is only 8 °C, lower than both other stations, so its air contains the least water vapor.' },
      { t: 'Allow 1 credit for explaining what Station Y\u2019s relative humidity shows. Acceptable responses include:' },
      { lv: 1, t: 'Station Y\u2019s air is closest to saturation because its air temperature (9 °C) is only 1 °C above its dewpoint (8 °C).' },
      { lv: 1, t: 'Cold air has a small capacity for water vapor, so a small amount of water vapor nearly fills it.' },
      { lv: 1, t: 'Relative humidity compares the water vapor present with the maximum possible at that temperature, not the amount alone.' },
      { t: 'Do not allow credit for naming Station Z with no data from the table.' }] },
  ] },
  { needs: ['d', 'e'], blocks: [
    { t: 'cq', credits: '[3 credits]' },
    { t: 'p', text: 'The table shows data for a parcel of air as it rose from Earth\u2019s surface. No heat was added to or removed from the parcel.' },
    { t: 'given', w: 330, head: ['Altitude (m)', 'Temperature (°C)', 'Relative humidity (%)'], rows: [['0', '26', '37'], ['500', '21', '46'], ['1,000', '16', '59'], ['1,500', '11', '76'], ['2,000', '6', '100'], ['2,500', '3', '100']] },
    { t: 'q', n: 'a', lines: 2, text: 'State the altitude of the cloud base. Support your answer with evidence from the table. [1]' },
    { t: 'q', n: 'b', lines: 2, text: 'Explain why the temperature of the parcel decreased as it rose from the surface to 2,000 m. [1]' },
    { t: 'q', n: 'c', lines: 3, text: 'On another day, the surface air temperature is again 26 °C, but the dewpoint at the surface is higher. State whether the cloud base on that day would be higher or lower than on the day shown in the table. Explain your reasoning. [1]' },
    { t: 'guide', items: [
      { t: 'a. Allow 1 credit for 2,000 m with evidence. Acceptable evidence includes:' },
      { lv: 1, t: 'Relative humidity first reaches 100% at 2,000 m.' }, { lv: 1, t: 'The air becomes saturated at 2,000 m.' },
      { lv: 1, t: 'Do not allow credit for 2,000 m with no evidence. Do not allow credit for 2,500 m.' },
      { t: 'b. Allow 1 credit for a response that links lower pressure to expansion and cooling. Acceptable responses include:' },
      { lv: 1, t: 'Air pressure decreases with altitude, so the parcel expands and cools.' }, { lv: 1, t: 'The parcel expanded as it rose, and expanding air cools.' },
      { lv: 1, t: 'Do not allow credit for \u201cit is colder higher up\u201d or for heat leaving the parcel.' },
      { t: 'c. Allow 1 credit for lower, with a correct explanation. Acceptable responses include:' },
      { lv: 1, t: 'Lower, because the dewpoint depression is smaller, so the air needs less cooling to reach its dewpoint.' },
      { lv: 1, t: 'Lower, because the rising air reaches saturation after rising a shorter distance.' },
      { lv: 1, t: 'Do not allow credit for \u201clower\u201d with no explanation.' }] },
  ] },
  { needs: ['a', 'b'], blocks: [
    { t: 'cq', credits: '[3 credits]' },
    { t: 'p', text: 'The table shows the air temperature and dewpoint at 5 a.m. on two mornings at a location on Long Island. Both mornings were clear and calm. On both mornings, the air temperature fell another 3 °C before sunrise.' },
    { t: 'given', w: 360, head: ['Morning', 'Air temperature at 5 a.m. (°C)', 'Dewpoint at 5 a.m. (°C)'], rows: [['Monday', '18', '17'], ['Tuesday', '18', '6']] },
    { t: 'q', n: 'a', lines: 4, text: 'Identify the morning on which fog formed before sunrise. Use the dewpoint depression on both mornings to support your answer. [2]' },
    { t: 'q', n: 'b', lines: 2, text: 'The fog disappeared a few hours after sunrise. Explain why. [1]' },
    { t: 'guide', items: [
      { t: 'a. Allow 2 credits, 1 for each of the following:' },
      { lv: 1, t: '1 credit for identifying Monday and using the dewpoint depression on both mornings: 1 °C on Monday and 12 °C on Tuesday.' },
      { lv: 1, t: '1 credit for explaining that 3 °C of cooling brought Monday\u2019s air down to its dewpoint, so the air became saturated and water vapor condensed, while Tuesday\u2019s air stayed well above its dewpoint.' },
      { lv: 1, t: 'Allow 1 credit only if Monday is supported with a correct explanation but the dewpoint depression is given for one morning only.' },
      { t: 'b. Allow 1 credit for a response that links warming to the droplets evaporating. Acceptable responses include:' },
      { lv: 1, t: 'The air temperature rose above the dewpoint, so the air was no longer saturated and the droplets evaporated.' },
      { lv: 1, t: 'Warmer air can hold more water vapor, so relative humidity fell below 100% and the fog evaporated.' },
      { lv: 1, t: 'Do not allow credit for \u201cthe Sun burned it off\u201d with no reference to temperature, dewpoint, capacity or evaporation.' }] }
  ] }
  ]
};

/* ── line drawings for the sheet (original; black and white so they photocopy cleanly) ── */
(function () {
const L = window.CC_LESSONS['cloud-formation-lab'];
const pen = (d, w, c, dash) => { d.setLineWidth(w); d.setDrawColor(c || '#111111'); d.setLineDashPattern(dash || [], 0); };
function arrow(d, x0, y0, x1, y1, o) { o = o || {}; const a = Math.atan2(y1 - y0, x1 - x0), hl = o.head || 7, w = o.w || 1.6;
  pen(d, w, o.c, o.dash); d.moveTo(x0, y0); if (o.cp) d.curveTo(o.cp[0], o.cp[1], o.cp[2], o.cp[3], x1, y1); else d.lineTo(x1 - Math.cos(a) * hl * 0.7, y1 - Math.sin(a) * hl * 0.7); d.stroke(); d.setLineDashPattern([], 0);
  const b = o.cp ? Math.atan2(y1 - o.cp[3], x1 - o.cp[2]) : a; d.setFillColor(o.c || '#111111');
  d.moveTo(x1, y1); d.lineTo(x1 - Math.cos(b - 0.42) * hl, y1 - Math.sin(b - 0.42) * hl); d.lineTo(x1 - Math.cos(b + 0.42) * hl, y1 - Math.sin(b + 0.42) * hl); d.close(); d.fill(); }
function cloud(d, cx, cy, s) { d.setFillColor('#ffffff'); pen(d, 1, '#111111');
  [[-1.5, 0.1, 0.8], [-0.55, -0.55, 1.05], [0.6, -0.35, 0.95], [1.5, 0.15, 0.75]].forEach(c => d.circle(cx + c[0] * s, cy + c[1] * s, c[2] * s, 'FD'));
  d.rect(cx - 1.95 * s, cy - 0.1 * s, 3.9 * s, 0.86 * s, 'F'); d.setFillColor('#ffffff'); [[-0.55, -0.55, 0.98], [0.6, -0.35, 0.88]].forEach(c => d.circle(cx + c[0] * s, cy + c[1] * s, c[2] * s, 'F'));
  d.moveTo(cx - 2.05 * s, cy + 0.76 * s); d.lineTo(cx + 2.02 * s, cy + 0.76 * s); d.stroke(); }

L.figures = {
  /* sea breeze: land warms faster than the ocean; air rises over land, sinks over water */
  'sea-breeze'(d, P, x, y, w, h) { const gy = y + h * 0.80, sx = x + w * 0.46;
    pen(d, 0.8, '#111111'); d.rect(x, y, w, h, 'S');
    d.setFillColor('#d9d9d9'); d.rect(x + 0.4, gy, sx - x - 0.4, y + h - gy - 0.4, 'F');
    pen(d, 0.5, '#555555'); for (let k = 0; k < 3; k++) { const yy = gy + 6 + k * 6.5; d.moveTo(sx + 5, yy); for (let u = sx + 5; u < x + w - 8; u += 12) d.curveTo(u + 3, yy - 2.6, u + 9, yy + 2.6, u + 12, yy); d.stroke(); }
    pen(d, 1, '#111111'); d.moveTo(x, gy); d.lineTo(x + w, gy); d.stroke();
    P.text(d, 'Land warms quickly', x + (sx - x) / 2, y + h - 5, { s: 7.6, b: true, a: 'center' }); { const t = 'Ocean stays cooler', tw = P.textW(d, t, { s: 7.6, b: true }), cx = sx + (x + w - sx) / 2; d.setFillColor('#ffffff'); d.rect(cx - tw / 2 - 3, y + h - 12.5, tw + 6, 10.5, 'F'); P.text(d, t, cx, y + h - 5, { s: 7.6, b: true, a: 'center' }); }
    const lx = x + w * 0.22, ox = x + w * 0.76, top = y + h * 0.30, low = gy - 9;
    cloud(d, lx, y + h * 0.17, 9);
    arrow(d, lx, low - 6, lx, y + h * 0.36, { w: 2 }); arrow(d, lx + 16, top, ox - 16, top, { w: 2 }); arrow(d, ox, y + h * 0.36, ox, low - 6, { w: 2 }); arrow(d, ox - 16, low, lx + 16, low, { w: 2 });
    P.text(d, 'Warm air', lx - 7, y + h * 0.52, { s: 7.4, a: 'right' }); P.text(d, 'rises', lx - 7, y + h * 0.52 + 9, { s: 7.4, a: 'right' });
    P.text(d, 'Cooler air', ox + 7, y + h * 0.52, { s: 7.4 }); P.text(d, 'sinks', ox + 7, y + h * 0.52 + 9, { s: 7.4 });
    P.text(d, 'Sea breeze', (lx + ox) / 2, low - 6, { s: 8.2, b: true, a: 'center' });
    const sunx = x + w - 22, suny = y + 20; pen(d, 0.9, '#111111'); d.circle(sunx, suny, 7.5, 'S'); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; d.moveTo(sunx + Math.cos(a) * 10, suny + Math.sin(a) * 10); d.lineTo(sunx + Math.cos(a) * 14, suny + Math.sin(a) * 14); } d.stroke(); },

  /* sling psychrometer: two thermometers on one frame, the wet bulb wrapped in a wick */
  psychrometer(d, P, x, y, w, h) { const bx = x + 54, bw = w - 150, t1 = y + 24, t2 = y + 58, th = 17;
    pen(d, 1, '#111111'); d.setFillColor('#f2f2f2'); d.roundedRect(bx - 8, t1 - 9, bw + 26, t2 + th + 15 - (t1 - 9), 5, 5, 'FD');
    const therm = (ty, x0, wet, val) => { d.setFillColor('#ffffff'); pen(d, 0.9, '#111111'); d.roundedRect(x0, ty, bx + bw - x0 + 8, th, 3, 3, 'FD');
      const X = v => bx + 10 + (v + 20) / 70 * (bw - 20), my = ty + 5.2;
      pen(d, 2.4, '#111111'); d.moveTo(x0 - (wet ? 2 : -4), my); d.lineTo(X(val), my); d.stroke();
      pen(d, 0.45, '#111111'); for (let v = -20; v <= 50; v += 2) { const big = v % 10 === 0; d.moveTo(X(v), ty + 8.4); d.lineTo(X(v), ty + (big ? 12.6 : 10.6)); } d.stroke();
      for (let v = -20; v <= 50; v += 10) P.text(d, String(v), X(v), ty + th + 8.5, { f: 'CourierPrime', b: true, s: 6.6, a: 'center' });
      if (wet) { d.setFillColor('#bdbdbd'); pen(d, 0.9, '#111111'); d.roundedRect(x0 - 26, ty + 0.5, 28, th - 1, 6, 6, 'FD'); pen(d, 0.4, '#555555'); for (let u = x0 - 22; u < x0; u += 4) { d.moveTo(u, ty + 2.5); d.lineTo(u, ty + th - 2.5); } d.stroke(); }
      else { d.setFillColor('#111111'); d.circle(x0 + 3, my, 3.4, 'F'); } };
    therm(t1, bx - 22, true, 15); therm(t2, bx + 6, false, 20);
    P.text(d, 'Wet bulb', bx - 50, t1 + th + 13, { s: 9, b: true }); P.text(d, 'Dry bulb', bx - 4, t2 + th + 28, { s: 9, b: true }); P.text(d, 'Scales in °C', bx + bw + 16, t2 + th + 28, { s: 7.6, c: '#555555', a: 'right' });
    const px = bx + bw + 30, py = (t1 + t2 + th) / 2; pen(d, 1.1, '#111111'); d.setFillColor('#ffffff'); d.circle(px, py, 5.5, 'FD'); d.circle(px, py, 2, 'S');
    d.moveTo(bx + bw + 18, py); d.lineTo(px - 5.5, py); d.stroke(); d.setFillColor('#d9d9d9'); d.roundedRect(px + 7, py - 6.5, 52, 13, 6, 6, 'FD'); },

  /* equal numbers of molecules; in humid air some nitrogen and oxygen are replaced by lighter water vapor */
  molecules(d, P, x, y, w, h) { const gap = 16, bw = (w - gap) / 2, bh = h - 30, r = 11.5;
    const spots = [[0.10, 0.12], [0.37, 0.04], [0.63, 0.14], [0.90, 0.06], [0.22, 0.54], [0.50, 0.46], [0.78, 0.56], [0.10, 0.96], [0.40, 0.90], [0.70, 1.0]];
    const kinds = { 28: { fill: '#ffffff', ink: '#111111' }, 32: { fill: '#c9c9c9', ink: '#111111' }, 18: { fill: '#111111', ink: '#ffffff' } };
    const mol = (cx, cy, m, rr) => { const k = kinds[m]; d.setFillColor(k.fill); pen(d, 0.9, '#111111'); d.circle(cx, cy, rr, 'FD'); P.text(d, String(m), cx, cy + rr * 0.3, { f: 'CourierPrime', b: true, s: rr * 0.86, c: k.ink, a: 'center' }); };
    [['Dry air', [28, 28, 32, 28, 28, 28, 28, 32, 28, 28]], ['Humid air', [28, 18, 32, 28, 18, 28, 28, 18, 28, 28]]].forEach((box, i) => { const x0 = x + i * (bw + gap);
      P.text(d, box[0], x0 + 2, y + 10, { s: 10, b: true }); pen(d, 1, '#111111'); d.roundedRect(x0, y + 16, bw, bh - 16, 7, 7, 'S');
      spots.forEach((s, k) => mol(x0 + 18 + s[0] * (bw - 36), y + 16 + 16 + s[1] * (bh - 16 - 32), box[1][k], r)); });
    let lx = x + 6; const ly = y + h - 9; [[28, 'Nitrogen (molecular weight 28)'], [32, 'Oxygen (32)'], [18, 'Water vapor (18)']].forEach(it => { mol(lx + 7, ly, it[0], 7); P.text(d, it[1], lx + 19, ly + 3, { s: 8.4 }); lx += 19 + P.textW(d, it[1], { s: 8.4 }) + 20; }); },

  /* temperature and dewpoint of rising air plotted against altitude; they meet at the cloud base */
  'cloud-base-graph'(d, P, x, y, w, h) { const ax = x + 62, ay = y + h - 34, top = y + 14, right = x + w - 16;
    arrow(d, ax, ay, ax, top, { w: 1.3 }); arrow(d, ax, ay, right, ay, { w: 1.3 });
    P.text(d, 'Temperature (°C)', (ax + right) / 2, ay + 22, { s: 9, b: true, a: 'center' });
    d.setFont('PublicSans', 'bold'); d.setFontSize(9); d.setTextColor('#111111'); d.text('Altitude (km)', ax - 40, (ay + top) / 2 + 28, { angle: 90 });
    const dry = [[right - 26, ay - 8], [ax + (right - ax) * 0.30, top + 30]], dew = [[ax + (right - ax) * 0.52, ay - 8], [ax + (right - ax) * 0.39, top + 30]];
    const t = ((dew[0][0] - dry[0][0]) * (dew[1][1] - dew[0][1]) - (dew[0][1] - dry[0][1]) * (dew[1][0] - dew[0][0])) / ((dry[1][0] - dry[0][0]) * (dew[1][1] - dew[0][1]) - (dry[1][1] - dry[0][1]) * (dew[1][0] - dew[0][0]));
    const ix = dry[0][0] + t * (dry[1][0] - dry[0][0]), iy = dry[0][1] + t * (dry[1][1] - dry[0][1]);
    pen(d, 0.7, '#555555', [4, 3]); d.moveTo(ax, iy); d.lineTo(ix, iy); d.stroke(); d.setLineDashPattern([], 0);
    cloud(d, ix + 2, iy - 15, 10);
    pen(d, 1.5, '#111111'); d.moveTo(dry[0][0], dry[0][1]); d.lineTo(dry[1][0], dry[1][1]); d.stroke();
    pen(d, 1.5, '#111111', [5, 3.5]); d.moveTo(dew[0][0], dew[0][1]); d.lineTo(dew[1][0], dew[1][1]); d.stroke(); d.setLineDashPattern([], 0);
    d.setFillColor('#111111'); d.circle(ix, iy, 2.4, 'F');
    P.text(d, 'Cloud base', ix + 34, iy - 2, { s: 8.6, b: true }); arrow(d, ix + 31, iy - 4, ix + 7, iy - 1, { w: 0.9, head: 5 });
    P.text(d, 'Altitude of', ax + 8, iy + 24, { s: 8.4 }); P.text(d, 'cloud base', ax + 8, iy + 34, { s: 8.4 }); arrow(d, ax + 20, iy + 15, ax + 6, iy + 3, { w: 0.9, head: 5 });
    const dm = [(dry[0][0] + ix) / 2, (dry[0][1] + iy) / 2]; P.text(d, 'Dry-bulb', dm[0] + 14, dm[1] - 12, { s: 8.4 }); P.text(d, 'temperature line', dm[0] + 14, dm[1] - 2, { s: 8.4 });
    const wm = [(dew[0][0] + ix) / 2, (dew[0][1] + iy) / 2]; P.text(d, 'Dewpoint line', wm[0] - 12, wm[1] + 10, { s: 8.4, a: 'right' }); arrow(d, wm[0] - 10, wm[1] + 7, wm[0] - 2, wm[1] + 2, { w: 0.9, head: 4.5 }); }
};
})();

/* ── what prints for a choice of parts (ids: the part ids to print; none given = all) ── */
(function () {
const L = window.CC_LESSONS['cloud-formation-lab'];
L.presets = [{ label: 'Full lesson', pages: ['a', 'b', 'c', 'd', 'e', 'f'] }, { label: 'Dewpoint & relative humidity', pages: ['a', 'b', 'c'] }, { label: 'Cloud formation', pages: ['d', 'e', 'f'] }];
L.assemble = function (ids, o) {
  const on = id => !ids || ids.includes(id), any = (...a) => a.some(on), cloud = any('d', 'e', 'f');
  const ask = {
    vapor: any('a', 'b') ? (on('c') ? 'What decides whether air is saturated, and how do we measure it?' : 'What decides whether air is saturated?') : 'How do we measure the moisture in the air?',
    cloud: any('e', 'f') ? 'Why do clouds have flat bases, and what sets how high they are?' : 'What happens to air as it rises?' };
  const top = [];
  if (o && o.teacher && L.parts.every(p => on(p.id))) top.push({ t: 'p', text: '**Suggested pacing:** Period 1: Parts A and B \u00b7 Period 2: Parts C and D \u00b7 Period 3: Parts E and F, Conclusion and closing questions' });
  if (cloud) top.push(...L.intro);
  top.push(...L.link);
  if (!on('a')) top.push(...L.defs, ...L.depression);
  const sections = [];
  for (const g of L.groups) { const ps = L.parts.filter(p => p.group === g.id && on(p.id)); if (!ps.length) continue;
    const blocks = [...(sections.length ? [] : top), { t: 'day', text: g.label }, { t: 'ask', text: 'Guiding question: ' + ask[g.id] }];
    ps.forEach((p, i) => { if (i) blocks.push({ t: 'sp', h: 6 }); for (const b of p.blocks) { if (b.t === 'defs') blocks.push(...L.defs); else blocks.push(b); } });
    if (g.id === 'cloud') blocks.push({ t: 'sp', h: 6 }, ...L.conclusion);
    sections.push({ id: g.id, label: g.label, blocks }); }
  const cqs = L.closing.filter(q => q.needs.every(on));
  if (cqs.length) sections.push({ id: 'closing', label: 'Closing questions',
    blocks: [{ t: 'day', text: 'Closing Questions' }].concat(...cqs.map((q, i) => q.blocks.map(b => b.t === 'cq' ? Object.assign({}, b, { text: 'Question ' + (i + 1) }) : b))) });
  return { title: cloud ? L.title : 'Dewpoint & Relative Humidity', file: cloud ? 'cloud-formation-lab-lesson' : 'dewpoint-relative-humidity-lesson', sections };
};
})();
