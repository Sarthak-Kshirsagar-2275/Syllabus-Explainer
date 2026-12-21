export function parseExplanationBlocks(text) {
  if (typeof text !== 'string' || !text.trim()) return [];

  const blocks = [];
  let activeList = null;

  for (const rawLine of text.replace(/\*\*/g, '').split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      activeList = null;
      continue;
    }

    if (/^\d+\.\s/.test(trimmed)) {
      activeList = null;
      blocks.push({ type: 'heading', text: trimmed.replace(/^\d+\.\s/, '') });
    } else if (/^[-*]\s/.test(trimmed)) {
      if (!activeList) {
        activeList = { type: 'list', items: [] };
        blocks.push(activeList);
      }
      activeList.items.push(trimmed.replace(/^[-*]\s/, ''));
    } else {
      activeList = null;
      blocks.push({ type: 'paragraph', text: trimmed });
    }
  }

  return blocks;
}

export function buildExplanationFragment(text) {
  const fragment = document.createDocumentFragment();
  const blocks = parseExplanationBlocks(text);

  for (const block of blocks) {
    if (block.type === 'heading') {
      const heading = document.createElement('h3');
      heading.textContent = block.text;
      fragment.appendChild(heading);
    } else if (block.type === 'list') {
      const list = document.createElement('ul');
      for (const itemText of block.items) {
        const item = document.createElement('li');
        item.textContent = itemText;
        list.appendChild(item);
      }
      fragment.appendChild(list);
    } else {
      const paragraph = document.createElement('p');
      paragraph.textContent = block.text;
      fragment.appendChild(paragraph);
    }
  }

  return fragment;
}
