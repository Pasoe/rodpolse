export function createToast(toast) {
	let timer = 0;
	return (text) => {
		toast.textContent = text;
		toast.classList.add("show");
		clearTimeout(timer);
		timer = setTimeout(() => toast.classList.remove("show"), 2600);
	};
}
