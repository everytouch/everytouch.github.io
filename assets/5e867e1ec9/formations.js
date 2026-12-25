// The two pickers on the formations page: your shape and theirs lead to one playbook.
import { $ } from './site.js';
const aim = () => {
  $('openBook').href = `${$('pair').dataset.books}${$('you').value}-v-${$('they').value}/`;
};
$('you').onchange = $('they').onchange = aim;
aim(); // the browser may have kept an earlier choice
