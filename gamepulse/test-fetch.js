fetch('http://localhost:3000/api/history?target=game&id=1&metric=downloads')
  .then(res => res.text())
  .then(text => console.log(text))
  .catch(err => console.error(err));
